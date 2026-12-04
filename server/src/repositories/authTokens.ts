import type { Queryable } from "../db";

export type TokenKind = "verify_email" | "reset_password" | "change_email";

export const authTokensRepo = {
  create: (db: Queryable, userId: number, kind: TokenKind, hash: string, minutes: number, newEmail: string | null = null) =>
    db.query("INSERT INTO auth_tokens (user_id, kind, token_hash, new_email, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' minutes')::interval)", [userId, kind, hash, newEmail, String(minutes)]),
  find: async (db: Queryable, kind: TokenKind, hash: string) =>
    (await db.query("SELECT id, user_id, new_email, expires_at > now() AS live, used_at FROM auth_tokens WHERE kind = $1 AND token_hash = $2", [kind, hash])).rows[0],
  /** Atomic single-use: only the caller that flips used_at gets rowCount 1. */
  consume: async (db: Queryable, id: number) => (await db.query("UPDATE auth_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL", [id])).rowCount === 1,
  invalidateOpen: (db: Queryable, userId: number, kind: TokenKind) => db.query("UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND kind = $2 AND used_at IS NULL", [userId, kind]),
  lastCreatedAt: async (db: Queryable, userId: number, kind: TokenKind) => (await db.query("SELECT created_at FROM auth_tokens WHERE user_id = $1 AND kind = $2 ORDER BY id DESC LIMIT 1", [userId, kind])).rows[0]?.created_at as Date | undefined,
};
