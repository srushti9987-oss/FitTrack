import type { Queryable } from "../db";

/** Never put secrets, tokens or passwords in `detail`. */
export const auditRepo = {
  log: (db: Queryable, userId: number | null, event: string, ip = "", detail = "") =>
    db.query("INSERT INTO audit_log (user_id, event, ip, detail) VALUES ($1,$2,$3,$4)", [userId, event, ip.slice(0, 64), detail.slice(0, 300)]),
  recentFor: async (db: Queryable, userId: number, limit = 15) => (await db.query("SELECT event, ip, created_at FROM audit_log WHERE user_id = $1 ORDER BY id DESC LIMIT $2", [userId, limit])).rows,
};
