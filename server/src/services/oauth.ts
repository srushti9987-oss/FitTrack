import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config";
import type { Db } from "../db";
import { auditRepo } from "../repositories/audit";
import { oauthRepo } from "../repositories/oauth";
import { usersRepo } from "../repositories/users";
import type { authService, ReqCtx } from "./auth";
import { type GoogleClient, pkce } from "./google";

export const OAUTH_COOKIE = "ft_oauth";
const STATE_TTL_S = 10 * 60;

/** Only same-site relative paths may be used as a post-login destination (prevents open redirects). */
export const safeNext = (v: unknown): string => (typeof v === "string" && /^\/(?![/\\])[\w\-./?=&%]*$/.test(v) && v.length < 200 ? v : "/dashboard");

export type OAuthFailure = "google_unavailable" | "google_cancelled" | "google_failed" | "google_unverified";

export const oauthService = (pool: Db, auth: ReturnType<typeof authService>, google: GoogleClient) => ({
  enabled: google.enabled,

  /** Starts the flow: returns the Google URL plus a signed, short-lived cookie value holding state, nonce and the PKCE verifier. */
  begin(next: unknown) {
    const state = crypto.randomBytes(24).toString("base64url");
    const nonce = crypto.randomBytes(24).toString("base64url");
    const { verifier, challenge } = pkce();
    const cookie = jwt.sign({ state, nonce, verifier, next: safeNext(next) }, config.jwtSecret, { expiresIn: STATE_TTL_S });
    return { url: google.authUrl({ state, nonce, challenge }), cookie };
  },

  /** Completes the flow. Every identity fact comes from Google's server-side response, never from the browser. */
  async complete(q: { code?: unknown; state?: unknown; error?: unknown }, cookie: unknown, ctx: ReqCtx): Promise<{ ok: true; token: string; next: string } | { ok: false; reason: OAuthFailure }> {
    let saved: { state: string; nonce: string; verifier: string; next: string };
    try { saved = jwt.verify(String(cookie ?? ""), config.jwtSecret) as typeof saved; } catch { return { ok: false, reason: "google_failed" }; }
    if (q.error) return { ok: false, reason: q.error === "access_denied" ? "google_cancelled" : "google_failed" };
    const given = Buffer.from(String(q.state ?? "")), want = Buffer.from(saved.state);
    if (typeof q.code !== "string" || !q.code || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return { ok: false, reason: "google_failed" };
    let id;
    try { id = await google.exchange(q.code, saved.verifier, saved.nonce); } catch { return { ok: false, reason: "google_failed" }; }
    if (!id.emailVerified) return { ok: false, reason: "google_unverified" };

    let userId: number;
    const linked = await oauthRepo.find(pool, "google", id.sub);
    if (linked) userId = linked.user_id;
    else {
      // Same verified email = same person: link to the existing account instead of creating a duplicate.
      let user = await usersRepo.findByEmail(pool, id.email);
      if (!user) {
        const name = (id.name.trim() || id.email.split("@")[0]).slice(0, 80);
        // Google users have no password; store a hash of random bytes nobody knows so the NOT NULL column stays honest.
        try { user = await auth.createUser(name, id.email, crypto.randomBytes(32).toString("base64url"), "user", true); }
        catch { user = await usersRepo.findByEmail(pool, id.email); if (!user) return { ok: false, reason: "google_failed" }; }
      } else await usersRepo.markVerified(pool, user.id);
      userId = user.id;
      await oauthRepo.link(pool, userId, "google", id.sub, id.email);
      await auditRepo.log(pool, userId, "oauth_linked", ctx.ip, "google");
    }
    await oauthRepo.touch(pool, "google", id.sub);
    return { ok: true, token: await auth.startLoginSession(userId, ctx, "google"), next: saved.next };
  },
});
