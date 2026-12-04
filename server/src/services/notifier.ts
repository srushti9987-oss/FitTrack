import type { Db, Queryable } from "../db";
import { logger } from "../logger";
import { type NewNotification, notificationsRepo } from "../repositories/notifications";

/**
 * In-app notifications. Pass `dedupeKey` for anything that could fire repeatedly
 * (e.g. `message:${conversationId}` so a burst of chat messages is ONE unread notification, `session-reminder:${id}`).
 * Never throws: a failed notification must not fail the action that caused it.
 */
export const notifierService = (pool: Db) => ({
  /** One live notification per dedupeKey: repeats refresh it and mark it unread again (e.g. chat bursts). */
  async notifyLatest(n: NewNotification, db: Queryable = pool): Promise<void> {
    try { await notificationsRepo.upsertUnread(db, n); } catch (err) { logger.warn({ err: (err as Error).message, type: n.type }, "notification failed"); }
  },
  async notify(n: NewNotification, db: Queryable = pool): Promise<void> {
    try { await notificationsRepo.insert(db, n); } catch (err) { logger.warn({ err: (err as Error).message, type: n.type }, "notification failed"); }
  },
});
export type Notifier = ReturnType<typeof notifierService>;
