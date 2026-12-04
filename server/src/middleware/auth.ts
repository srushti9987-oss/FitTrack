import type { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import type { Db } from "../db";
import { forbidden, unauthorized } from "../errors";
import { sessionsRepo } from "../repositories/sessions";
import { usersRepo } from "../repositories/users";
import type { Role } from "../types";

export const COOKIE = "ft_token";
export const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: config.cookieSecure, path: "/", maxAge: config.sessionDays * 24 * 3600 * 1000 });

const TOUCH_AFTER_MS = 5 * 60_000;

async function resolve(pool: Db, req: Request) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  let claims: jwt.JwtPayload;
  try { claims = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload; } catch { throw unauthorized("Your session expired. Please log in again."); }
  if (typeof claims.sid !== "string") throw unauthorized("Your session expired. Please log in again.");
  // The session row is the source of truth: logout, password reset and "log out everywhere" revoke it immediately.
  const session = await sessionsRepo.findActive(pool, claims.sid);
  if (!session || session.user_id !== Number(claims.sub)) throw unauthorized("Your session expired. Please log in again.");
  const user = await usersRepo.findById(pool, session.user_id);
  if (!user) throw unauthorized();
  if (Date.now() - new Date(session.last_seen_at).getTime() > TOUCH_AFTER_MS) await sessionsRepo.touch(pool, session.id);
  return { id: user.id as number, role: user.role as Role, sessionId: session.id as string, emailVerified: !!user.email_verified_at };
}

/** Requires a valid, unrevoked session. Role and verification status are re-read from the database on every request. */
export const authenticate = (pool: Db): RequestHandler => async (req: Request, _res: Response, next: NextFunction) => {
  try { const u = await resolve(pool, req); if (!u) throw unauthorized(); req.user = u; next(); } catch (e) { next(e); }
};

/** Attaches req.user when a valid session exists, otherwise carries on anonymously. */
export const optionalAuth = (pool: Db): RequestHandler => async (req, _res, next) => {
  try { const u = await resolve(pool, req).catch(() => null); if (u) req.user = u; next(); } catch (e) { next(e); }
};

export const requireRole = (...roles: Role[]): RequestHandler => (req, _res, next) =>
  req.user && roles.includes(req.user.role) ? next() : next(forbidden("You do not have access to this."));

/** Gate for features that involve other people (trainer invitations, messaging). */
export const requireVerified: RequestHandler = (req, _res, next) =>
  req.user?.emailVerified ? next() : next(Object.assign(forbidden("Verify your email address to use this feature."), { code: "email_not_verified" }));
