import type { Queryable } from "../db";

export const sessionsRepo = {
  create: (db: Queryable, id: string, userId: number, userAgent: string, ip: string, days: number) =>
    db.query("INSERT INTO sessions (id, user_id, user_agent, ip, expires_at) VALUES ($1,$2,$3,$4, now() + ($5 || ' days')::interval)", [id, userId, userAgent.slice(0, 300), ip.slice(0, 64), String(days)]),
  /** An active session = not revoked and not expired. */
  findActive: async (db: Queryable, id: string) => (await db.query("SELECT id, user_id, last_seen_at FROM sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > now()", [id])).rows[0],
  touch: (db: Queryable, id: string) => db.query("UPDATE sessions SET last_seen_at = now() WHERE id = $1", [id]),
  revoke: (db: Queryable, id: string, userId: number) => db.query("UPDATE sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL", [id, userId]),
  revokeAll: (db: Queryable, userId: number, exceptId?: string) =>
    db.query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND ($2::text IS NULL OR id <> $2)", [userId, exceptId ?? null]),
  listActive: async (db: Queryable, userId: number) => (await db.query("SELECT id, user_agent, ip, created_at, last_seen_at FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC LIMIT 20", [userId])).rows,
};
