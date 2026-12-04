import type { Request, Response } from "express";
import { COOKIE, cookieOptions } from "../middleware/auth";
import { asyncHandler as h } from "../middleware/security";
import { publicUser, usersRepo } from "../repositories/users";
import * as s from "../schemas";
import type { Services } from "../services";
import type { ReqCtx } from "../services/auth";
import { OAUTH_COOKIE, safeNext } from "../services/oauth";
import { config } from "../config";

const ctx = (req: Request): ReqCtx => ({ ip: req.ip ?? "", userAgent: String(req.headers["user-agent"] ?? "") });
const setSession = (res: Response, token: string) => res.cookie(COOKIE, token, cookieOptions());
const clearSession = (res: Response) => res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
const GENERIC_RESET = "If an account exists for this email, you will receive a password reset link.";

const webUrl = (path: string) => `${config.webOrigin[0]}${path}`;
const oauthCookie = { httpOnly: true, sameSite: "lax" as const, secure: config.cookieSecure, path: "/api/auth/google", maxAge: 10 * 60 * 1000 };

export const authControllers = (svc: Services) => ({
  register: h(async (req, res) => { const b = s.registerSchema.parse(req.body); const r = await svc.auth.register(b.name, b.email, b.password, ctx(req), b.accountType); setSession(res, r.token); res.status(201).json({ user: r.user }); }),
  login: h(async (req, res) => { const b = s.loginSchema.parse(req.body); const r = await svc.auth.login(b.email, b.password, ctx(req)); setSession(res, r.token); res.json({ user: r.user }); }),
  logout: h(async (req, res) => { if (req.user) await svc.auth.logout(req.user.id, req.user.sessionId); clearSession(res); res.json({ ok: true }); }),
  logoutAll: h(async (req, res) => { await svc.auth.logoutAll(req.user.id); clearSession(res); res.json({ ok: true }); }),
  providers: h(async (_req, res) => res.json({ google: svc.oauth.enabled, devMail: config.email.transport === "dev" && !config.isProd })),
  googleStart: h(async (req, res) => {
    if (!svc.oauth.enabled) return res.redirect(webUrl("/login?error=google_unavailable"));
    const { url, cookie } = svc.oauth.begin(req.query.next);
    res.cookie(OAUTH_COOKIE, cookie, oauthCookie).redirect(url);
  }),
  googleCallback: h(async (req, res) => {
    const cookie = req.cookies?.[OAUTH_COOKIE];
    res.clearCookie(OAUTH_COOKIE, { ...oauthCookie, maxAge: undefined });
    if (!svc.oauth.enabled) return res.redirect(webUrl("/login?error=google_unavailable"));
    const r = await svc.oauth.complete(req.query, cookie, ctx(req));
    if (!r.ok) return res.redirect(webUrl(`/login?error=${r.reason}`));
    setSession(res, r.token);
    res.redirect(webUrl(safeNext(r.next)));
  }),
  me: h(async (req, res) => {
    const user = publicUser(await usersRepo.findById(svc.pool, req.user.id));
    res.json({ user: { ...user, isClient: (await svc.relations.trainerIdsOf(req.user.id)).length > 0 } });
  }),
  verifyEmail: h(async (req, res) => res.json(await svc.auth.verifyEmail(s.tokenSchema.parse(req.body).token))),
  resendVerification: h(async (req, res) => {
    const email = req.user ? (await usersRepo.findById(svc.pool, req.user.id)).email : s.forgotSchema.parse(req.body).email;
    await svc.auth.resendVerification(email);
    res.json({ message: "If this account needs verification, a new link is on its way." });
  }),
  forgotPassword: h(async (req, res) => { await svc.auth.forgotPassword(s.forgotSchema.parse(req.body).email, ctx(req)); res.json({ message: GENERIC_RESET }); }),
  resetPassword: h(async (req, res) => { const b = s.resetSchema.parse(req.body); await svc.auth.resetPassword(b.token, b.password, ctx(req)); clearSession(res); res.json({ message: "Password updated. Please log in with your new password." }); }),
  changePassword: h(async (req, res) => { const b = s.changePasswordSchema.parse(req.body); await svc.auth.changePassword(req.user.id, req.user.sessionId, b.currentPassword, b.newPassword, ctx(req)); res.json({ message: "Password changed. Other devices were signed out." }); }),
  changeEmail: h(async (req, res) => { const b = s.changeEmailSchema.parse(req.body); await svc.auth.requestEmailChange(req.user.id, b.newEmail, b.password); res.json({ message: "We sent a confirmation link to your new address. Your login email changes once you confirm it." }); }),
  deleteAccount: h(async (req, res) => { await svc.auth.deleteAccount(req.user.id, s.passwordOnlySchema.parse(req.body).password); clearSession(res); res.status(204).end(); }),
  sessions: h(async (req, res) => res.json(await svc.auth.sessions(req.user.id, req.user.sessionId))),
  revokeSession: h(async (req, res) => { await svc.auth.revokeSession(req.user.id, s.sessionIdParam.parse(req.params).id); res.status(204).end(); }),
});
