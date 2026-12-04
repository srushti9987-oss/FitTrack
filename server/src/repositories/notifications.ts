import type { Queryable } from "../db";

export interface NewNotification { userId: number; type: string; title: string; body?: string; link?: string; dedupeKey?: string; }
const map = (r: any) => ({ id: r.id as number, type: r.type as string, title: r.title as string, body: r.body as string, link: (r.link ?? null) as string | null, read: !!r.read_at, createdAt: r.created_at as Date });

export const notificationsRepo = {
  /** Inserts unless the same (user, dedupeKey) already exists. Returns true when a row was created. */
  insert: async (db: Queryable, n: NewNotification) =>
    (await db.query("INSERT INTO notifications (user_id, type, title, body, link, dedupe_key) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id, dedupe_key) DO NOTHING", [n.userId, n.type, n.title, n.body ?? "", n.link ?? null, n.dedupeKey ?? null])).rowCount === 1,
  /** Like insert, but a repeat of the same key refreshes the existing row and marks it unread again (one live notification per key). */
  upsertUnread: (db: Queryable, n: NewNotification) =>
    db.query("INSERT INTO notifications (user_id, type, title, body, link, dedupe_key) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id, dedupe_key) DO UPDATE SET title = $3, body = $4, link = $5, read_at = NULL, created_at = now()", [n.userId, n.type, n.title, n.body ?? "", n.link ?? null, n.dedupeKey ?? null]),
  markReadByKey: (db: Queryable, userId: number, key: string) => db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND dedupe_key = $2 AND read_at IS NULL", [userId, key]),
  list: async (db: Queryable, userId: number, unreadOnly = false, limit = 30) => (await db.query(`SELECT * FROM notifications WHERE user_id = $1 ${unreadOnly ? "AND read_at IS NULL" : ""} ORDER BY created_at DESC, id DESC LIMIT $2`, [userId, limit])).rows.map(map),
  unreadCount: async (db: Queryable, userId: number) => Number((await db.query("SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL", [userId])).rows[0].n),
  markRead: async (db: Queryable, userId: number, id: number) => (await db.query("UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL", [id, userId])).rowCount ?? 0,
  markAllRead: (db: Queryable, userId: number) => db.query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL", [userId]),
};
