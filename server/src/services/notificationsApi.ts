import type { Db } from "../db";
import { notFound } from "../errors";
import { notificationsRepo } from "../repositories/notifications";

export const notificationsApiService = (pool: Db, ensureReminders: (userId: number) => Promise<void>) => ({
  async list(userId: number, unreadOnly: boolean) {
    await ensureReminders(userId);
    return { items: await notificationsRepo.list(pool, userId, unreadOnly), unreadCount: await notificationsRepo.unreadCount(pool, userId) };
  },
  async read(userId: number, id: number) { if (!(await notificationsRepo.markRead(pool, userId, id))) throw notFound("Notification not found."); },
  readAll: (userId: number) => notificationsRepo.markAllRead(pool, userId),
});
