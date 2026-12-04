import type { Queryable } from "../db";

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
export const messagingRepo = {
  find: async (db: Queryable, id: number) => (await db.query("SELECT id, trainer_id, client_id FROM conversations WHERE id = $1", [id])).rows[0],
  findPair: async (db: Queryable, trainerId: number, clientId: number) => (await db.query("SELECT id FROM conversations WHERE trainer_id = $1 AND client_id = $2", [trainerId, clientId])).rows[0],
  create: async (db: Queryable, trainerId: number, clientId: number) => (await db.query("INSERT INTO conversations (trainer_id, client_id) VALUES ($1,$2) RETURNING id", [trainerId, clientId])).rows[0].id as number,
  listFor: async (db: Queryable, userId: number) => {
    const rows = (await db.query(
      `SELECT c.id, c.trainer_id, c.client_id, c.last_message_at, u.id AS other_id, u.name AS other_name
       FROM conversations c JOIN users u ON u.id = CASE WHEN c.trainer_id = $1 THEN c.client_id ELSE c.trainer_id END
       WHERE c.trainer_id = $1 OR c.client_id = $1 ORDER BY c.last_message_at DESC, c.id DESC`, [userId])).rows;
    const unread = (await db.query("SELECT conversation_id, COUNT(*) AS n FROM messages WHERE sender_id <> $1 AND read_at IS NULL GROUP BY conversation_id", [userId])).rows;
    return rows.map((r) => ({ ...r, unread: Number(unread.find((u) => u.conversation_id === r.id)?.n ?? 0) }));
  },
  lastMessages: async (db: Queryable, convIds: number[]) => {
    if (!convIds.length) return [];
    const ph = convIds.map((_, i) => `$${i + 1}`).join(",");
    return (await db.query(`SELECT m.conversation_id, m.body, m.sender_id, m.created_at FROM messages m WHERE m.id IN (SELECT MAX(id) FROM messages WHERE conversation_id IN (${ph}) GROUP BY conversation_id)`, convIds)).rows;
  },
  matchingConversationIds: async (db: Queryable, userId: number, q: string) =>
    (await db.query("SELECT DISTINCT m.conversation_id FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE (c.trainer_id = $1 OR c.client_id = $1) AND m.body ILIKE $2", [userId, `%${q}%`])).rows.map((r) => r.conversation_id as number),
  page: async (db: Queryable, convId: number, before: number | undefined, limit: number) =>
    (await db.query(`SELECT id, sender_id, body, created_at, read_at FROM messages WHERE conversation_id = $1 ${before ? "AND id < $3" : ""} ORDER BY id DESC LIMIT $2`, before ? [convId, limit, before] : [convId, limit])).rows
      .reverse().map((r) => ({ id: r.id as number, senderId: r.sender_id as number, body: r.body as string, createdAt: iso(r.created_at), read: !!r.read_at })),
  insert: async (db: Queryable, convId: number, senderId: number, body: string) => {
    const r = (await db.query("INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1,$2,$3) RETURNING id, created_at", [convId, senderId, body])).rows[0];
    await db.query("UPDATE conversations SET last_message_at = now() WHERE id = $1", [convId]);
    return { id: r.id as number, senderId, body, createdAt: iso(r.created_at), read: false };
  },
  markRead: async (db: Queryable, convId: number, readerId: number) =>
    (await db.query("UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL", [convId, readerId])).rowCount ?? 0,
  unreadTotal: async (db: Queryable, userId: number) =>
    Number((await db.query("SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE (c.trainer_id = $1 OR c.client_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL", [userId])).rows[0].n),
};
