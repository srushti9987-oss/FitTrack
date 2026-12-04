import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { type Db, withTx } from "../db";
import { AppError, badRequest, conflict, forbidden, unauthorized } from "../errors";
import { logger } from "../logger";
import { type Mailer, templates } from "../mail/mailer";
import { auditRepo } from "../repositories/audit";
import { authTokensRepo, type TokenKind } from "../repositories/authTokens";
import { profilesRepo } from "../repositories/profiles";
import { sessionsRepo } from "../repositories/sessions";
import { publicUser, usersRepo } from "../repositories/users";
import type { Role } from "../types";

export interface ReqCtx { ip: string; userAgent: string; }
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");
// Compared against when an email is unknown so response time does not reveal whether the account exists.
const DUMMY_HASH = bcrypt.hashSync("fittrack-dummy-password", config.bcryptRounds);
const RESEND_COOLDOWN_MS = 60_000;

export const authService = (pool: Db, mailer: Mailer) => {
  const sign = (userId: number, sid: string) => jwt.sign({ sub: String(userId), sid }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  const safeSend = async (to: string, mail: { subject: string; text: string }) => {
    try { await mailer.send({ to, ...mail }); } catch (err) { logger.error({ err: (err as Error).message, subject: mail.subject }, "email delivery failed"); }
  };
  const startSession = async (userId: number, ctx: ReqCtx) => {
    const sid = crypto.randomUUID();
    await sessionsRepo.create(pool, sid, userId, ctx.userAgent, ctx.ip, config.sessionDays);
    return sign(userId, sid);
  };
  const issueToken = async (db: Db, userId: number, kind: TokenKind, newEmail: string | null = null) => {
    await authTokensRepo.invalidateOpen(db, userId, kind);
    const token = newToken();
    await authTokensRepo.create(db, userId, kind, sha256(token), config.tokenTtlMin[kind], newEmail);
    return token;
  };
  const checkPassword = async (userId: number, password: string) => {
    const row = await usersRepo.findWithHash(pool, userId);
    if (!row || !(await bcrypt.compare(password, row.password_hash))) throw new AppError(403, "Current password is incorrect.", "wrong_password");
    return row;
  };

  /** User and default profile are created together or not at all. */
  const createUser = (name: string, email: string, password: string, role: Role = "user", verified = false) =>
    withTx(pool, async (db) => {
      if (await usersRepo.findByEmail(db, email)) throw conflict("An account with this email already exists.");
      const user = await usersRepo.create(db, name, email, await bcrypt.hash(password, config.bcryptRounds), role, verified);
      await profilesRepo.createDefault(db, user.id);
      return user;
    });

  return {
    createUser,

    /** Signs an already-authenticated identity in (used by Google sign-in after the provider response is validated). */
    async startLoginSession(userId: number, ctx: ReqCtx, method: string) {
      await usersRepo.touchLogin(pool, userId);
      await auditRepo.log(pool, userId, `login_${method}`, ctx.ip, ctx.userAgent);
      return startSession(userId, ctx);
    },

    async register(name: string, email: string, password: string, ctx: ReqCtx, role: Role = "user") {
      const user = await createUser(name, email, password, role);
      const token = await issueToken(pool, user.id, "verify_email");
      await safeSend(user.email, templates.verifyEmail(user.name, token));
      await auditRepo.log(pool, user.id, "register", ctx.ip);
      return { user: publicUser(user), token: await startSession(user.id, ctx) };
    },

    async login(email: string, password: string, ctx: ReqCtx) {
      const row = await usersRepo.findByEmail(pool, email);
      const ok = await bcrypt.compare(password, row?.password_hash ?? DUMMY_HASH);
      if (!row || !ok) { await auditRepo.log(pool, row?.id ?? null, "login_failed", ctx.ip); throw unauthorized("Email or password is incorrect."); }
      await usersRepo.touchLogin(pool, row.id);
      await auditRepo.log(pool, row.id, "login", ctx.ip, ctx.userAgent);
      return { user: publicUser(row), token: await startSession(row.id, ctx) };
    },

    async logout(userId: number, sessionId: string) { await sessionsRepo.revoke(pool, sessionId, userId); await auditRepo.log(pool, userId, "logout"); },
    async logoutAll(userId: number) { await sessionsRepo.revokeAll(pool, userId); await auditRepo.log(pool, userId, "logout_all"); },

    /** Handles both signup verification and email-change confirmation links. */
    async verifyEmail(token: string) {
      const hash = sha256(token);
      const found = (await authTokensRepo.find(pool, "verify_email", hash)) ?? (await authTokensRepo.find(pool, "change_email", hash));
      if (!found) throw badRequest("This verification link is not valid.");
      const user = await usersRepo.findById(pool, found.user_id);
      if (!user) throw badRequest("This verification link is not valid.");
      if (found.used_at) { if (user.email_verified_at) return { status: "already_verified" as const }; throw badRequest("This verification link has already been used."); }
      if (!found.live) throw new AppError(410, "This verification link has expired. Request a new one.", "token_expired");
      if (!(await authTokensRepo.consume(pool, found.id))) throw badRequest("This verification link has already been used.");
      if (found.new_email) {
        if (await usersRepo.findByEmail(pool, found.new_email)) throw conflict("That email address is already in use.");
        await usersRepo.setEmail(pool, user.id, found.new_email);
        await safeSend(user.email, templates.emailChanged(user.name, found.new_email));
        await auditRepo.log(pool, user.id, "email_changed");
        return { status: "email_changed" as const };
      }
      await usersRepo.markVerified(pool, user.id);
      await auditRepo.log(pool, user.id, "email_verified");
      return { status: "verified" as const };
    },

    /** Always resolves the same way so it cannot be used to discover accounts; rate-limited at the route. */
    async resendVerification(email: string) {
      const user = await usersRepo.findByEmail(pool, email);
      if (!user || user.email_verified_at) return;
      const last = await authTokensRepo.lastCreatedAt(pool, user.id, "verify_email");
      if (last && Date.now() - new Date(last).getTime() < RESEND_COOLDOWN_MS) return;
      await safeSend(user.email, templates.verifyEmail(user.name, await issueToken(pool, user.id, "verify_email")));
    },

    async forgotPassword(email: string, ctx: ReqCtx) {
      const user = await usersRepo.findByEmail(pool, email);
      if (!user) return;
      const last = await authTokensRepo.lastCreatedAt(pool, user.id, "reset_password");
      if (last && Date.now() - new Date(last).getTime() < RESEND_COOLDOWN_MS) return;
      await safeSend(user.email, templates.resetPassword(user.name, await issueToken(pool, user.id, "reset_password")));
      await auditRepo.log(pool, user.id, "password_reset_requested", ctx.ip);
    },

    async resetPassword(token: string, newPassword: string, ctx: ReqCtx) {
      const found = await authTokensRepo.find(pool, "reset_password", sha256(token));
      if (!found || found.used_at || !found.live) throw new AppError(400, "This reset link is invalid or has expired. Request a new one.", "invalid_token");
      const hash = await bcrypt.hash(newPassword, config.bcryptRounds);
      const user = await withTx(pool, async (db) => {
        if (!(await authTokensRepo.consume(db, found.id))) throw new AppError(400, "This reset link is invalid or has expired. Request a new one.", "invalid_token");
        await usersRepo.setPassword(db, found.user_id, hash);
        await usersRepo.markVerified(db, found.user_id);   // they just proved they control the mailbox
        await sessionsRepo.revokeAll(db, found.user_id);
        await authTokensRepo.invalidateOpen(db, found.user_id, "reset_password");
        await auditRepo.log(db, found.user_id, "password_reset", ctx.ip);
        return usersRepo.findById(db, found.user_id);
      });
      await safeSend(user.email, templates.passwordChanged(user.name));
    },

    async changePassword(userId: number, sessionId: string, current: string, next: string, ctx: ReqCtx) {
      await checkPassword(userId, current);
      if (current === next) throw badRequest("Choose a password different from your current one.");
      const hash = await bcrypt.hash(next, config.bcryptRounds);
      await withTx(pool, async (db) => {
        await usersRepo.setPassword(db, userId, hash);
        await sessionsRepo.revokeAll(db, userId, sessionId);
        await auditRepo.log(db, userId, "password_changed", ctx.ip);
      });
      const user = await usersRepo.findById(pool, userId);
      await safeSend(user.email, templates.passwordChanged(user.name));
    },

    async requestEmailChange(userId: number, newEmail: string, password: string) {
      const user = await checkPassword(userId, password);
      if (newEmail === user.email) throw badRequest("That is already your email address.");
      if (await usersRepo.findByEmail(pool, newEmail)) throw conflict("That email address is already in use.");
      await safeSend(newEmail, templates.changeEmail(user.name, await issueToken(pool, userId, "change_email", newEmail)));
      await auditRepo.log(pool, userId, "email_change_requested");
    },

    async deleteAccount(userId: number, password: string) {
      const user = await checkPassword(userId, password);
      if (user.role === "admin") {
        const admins = Number((await pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")).rows[0].n);
        if (admins <= 1) throw forbidden("You are the only administrator. Promote another admin first.");
      }
      await usersRepo.remove(pool, userId);
    },

    async sessions(userId: number, currentId: string) {
      const rows = await sessionsRepo.listActive(pool, userId);
      return {
        sessions: rows.map((s) => ({ id: s.id, current: s.id === currentId, device: describeAgent(s.user_agent), ip: s.ip, createdAt: s.created_at, lastSeenAt: s.last_seen_at })),
        activity: (await auditRepo.recentFor(pool, userId)).map((a) => ({ event: a.event, ip: a.ip, at: a.created_at })),
      };
    },
    async revokeSession(userId: number, id: string) { await sessionsRepo.revoke(pool, id, userId); },

    async ensureAdmin(email: string, password: string) {
      if (!email || !password || (await usersRepo.findByEmail(pool, email))) return;
      await createUser("Admin", email, password, "admin", true);
    },
  };
};

/** Coarse, human-readable device label from a User-Agent string. */
export function describeAgent(ua: string): string {
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "unknown OS";
  return `${browser} on ${os}`;
}
