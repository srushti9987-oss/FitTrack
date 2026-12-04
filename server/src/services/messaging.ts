import { type Db, withTx } from "../db";
import { forbidden, notFound } from "../errors";
import { messagingRepo } from "../repositories/messaging";
import { notificationsRepo } from "../repositories/notifications";
import { usersRepo } from "../repositories/users";
import type { Shared } from ".";

export const messagingService = (pool: Db, shared: Shared) => {
  const { relations, notifier } = shared;
  /** Participants only. Anyone else gets 404 so conversation ids cannot be probed. */
  async function participant(userId: number, convId: number) {
    const c = await messagingRepo.find(pool, convId);
    if (!c || (c.trainer_id !== userId && c.client_id !== userId)) throw notFound("Conversation not found.");
    return c;
  }
  const connected = (c: { trainer_id: number; client_id: number }) => relations.isActive(pool, c.trainer_id, c.client_id);

  return {
    async open(userId: number, otherId: number) {
      let trainerId: number, clientId: number;
      if (await relations.isActive(pool, userId, otherId)) { trainerId = userId; clientId = otherId; }
      else if (await relations.isActive(pool, otherId, userId)) { trainerId = otherId; clientId = userId; }
      else throw notFound("Conversation not found.");
      const id = (await messagingRepo.findPair(pool, trainerId, clientId))?.id ?? (await messagingRepo.create(pool, trainerId, clientId));
      return { id };
    },
    async list(userId: number, q?: string) {
      let rows = await messagingRepo.listFor(pool, userId);
      const last = await messagingRepo.lastMessages(pool, rows.map((r) => r.id));
      if (q) {
        const needle = q.toLowerCase(); const hits = new Set(await messagingRepo.matchingConversationIds(pool, userId, q));
        rows = rows.filter((r) => r.other_name.toLowerCase().includes(needle) || hits.has(r.id));
      }
      const items = [];
      for (const r of rows) {
        const m = last.find((x) => x.conversation_id === r.id);
        items.push({ id: r.id as number, other: { id: r.other_id as number, name: r.other_name as string }, unreadCount: Number(r.unread), canSend: await connected(r),
          lastMessage: m ? { body: String(m.body).slice(0, 120), at: new Date(m.created_at).toISOString(), mine: m.sender_id === userId } : null });
      }
      return { items };
    },
    async messages(userId: number, convId: number, before: number | undefined, limit: number) {
      const c = await participant(userId, convId);
      return { items: await messagingRepo.page(pool, convId, before, limit), canSend: await connected(c) };
    },
    async send(userId: number, convId: number, body: string) {
      const c = await participant(userId, convId);
      if (!(await connected(c))) throw Object.assign(forbidden("This conversation is read-only because you are no longer connected."), { code: "relationship_ended" });
      const msg = await withTx(pool, (db) => messagingRepo.insert(db, convId, userId, body));
      const recipient = c.trainer_id === userId ? c.client_id : c.trainer_id;
      const me = await usersRepo.findById(pool, userId);
      // One live notification per conversation: a burst of messages is a single unread entry.
      await notifier.notifyLatest({ userId: recipient, type: "message", title: `New message from ${me.name}`, body: body.slice(0, 100), link: `/messages?c=${convId}`, dedupeKey: `message:${convId}` });
      return msg;
    },
    async markRead(userId: number, convId: number) {
      await participant(userId, convId);
      await messagingRepo.markRead(pool, convId, userId);
      await notificationsRepo.markReadByKey(pool, userId, `message:${convId}`);
    },
    unreadCount: async (userId: number) => ({ count: await messagingRepo.unreadTotal(pool, userId) }),
  };
};
