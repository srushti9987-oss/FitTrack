import { type Db } from "../db";
import { canJoin } from "../domain/sessionWindow";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { sessionsRepo2 } from "../repositories/trainerSessions";
import { providers } from "../video/provider";
import { config } from "../config";
import { fmtWhen } from "./when";
import type { Shared } from ".";

type S = NonNullable<Awaited<ReturnType<typeof sessionsRepo2.get>>>;
export const sessionService = (pool: Db, shared: Shared) => {
  const { relations, notifier } = shared;

  /** Clients only receive the meeting link inside the join window; the trainer always has it. */
  const view = (s: S, userId: number, now = new Date()) => {
    const join = canJoin({ status: s.status, startsAt: s.startsAtDate, durationMin: s.durationMin }, now), isTrainer = s.trainerId === userId;
    return { id: s.id, title: s.title, startsAt: s.startsAt, durationMin: s.durationMin, status: s.status, agenda: s.agenda, videoProvider: s.videoProvider,
      trainer: { id: s.trainerId, name: s.trainerName }, client: { id: s.clientId, name: s.clientName }, canJoin: join, joinUrl: isTrainer || join ? s.joinUrl : null, isTrainer };
  };
  async function mine(userId: number, id: number) {
    const s = await sessionsRepo2.get(pool, id);
    if (!s || (s.trainerId !== userId && s.clientId !== userId)) throw notFound("Session not found.");
    return s;
  }
  async function ownedByTrainer(userId: number, id: number) {
    const s = await mine(userId, id);
    if (s.trainerId !== userId) throw notFound("Session not found.");   // clients get 404 on trainer-only resources
    return s;
  }
  /** Reminders are created lazily (no cron): sessions starting within the hour notify both people once. */
  async function ensureReminders(userId: number) {
    for (const s of await sessionsRepo2.startingSoon(pool, userId, 60))
      await notifier.notify({ userId, type: "session_reminder", title: `Starting soon: ${s.title}`, body: fmtWhen(s.startsAt), dedupeKey: `session-reminder:${s.id}:${userId}:${s.startsAt}` });
  }

  return {
    ensureReminders,
    async create(trainer: { id: number; name: string }, i: { clientId: number; title: string; startsAt: string; durationMin: number; agenda: string; joinUrl?: string }) {
      await relations.assertActive(trainer.id, i.clientId);
      if (new Date(i.startsAt).getTime() <= Date.now()) throw badRequest("Choose a time in the future.");
      const provider = i.joinUrl ? "custom" : config.videoProvider in providers ? config.videoProvider : "jitsi";
      const joinUrl = i.joinUrl ?? (await providers[provider].createMeeting()).joinUrl;
      const id = await sessionsRepo2.insert(pool, { trainerId: trainer.id, clientId: i.clientId, title: i.title, startsAt: i.startsAt, durationMin: i.durationMin, agenda: i.agenda, provider, joinUrl });
      await notifier.notify({ userId: i.clientId, type: "session_scheduled", title: `${trainer.name} scheduled a session`, body: `${i.title} · ${fmtWhen(i.startsAt)}`, dedupeKey: `session-scheduled:${id}` });
      return view((await sessionsRepo2.get(pool, id))!, trainer.id);
    },
    async list(userId: number, f: { scope: string; clientId?: number }) {
      await ensureReminders(userId);
      return { items: (await sessionsRepo2.listFor(pool, userId, f)).map((s) => view(s, userId)) };
    },
    async get(userId: number, id: number) { return view(await mine(userId, id), userId); },
    async update(trainer: { id: number; name: string }, id: number, p: { title?: string; startsAt?: string; durationMin?: number; agenda?: string; status?: "CANCELLED" | "COMPLETED"; joinUrl?: string }) {
      const s = await mine(trainer.id, id);
      if (s.trainerId !== trainer.id) throw forbidden("Only the trainer can change a session.");
      if (s.status !== "SCHEDULED") throw conflict(`This session is already ${s.status.toLowerCase()}.`);
      const startsAt = p.startsAt ?? s.startsAt;
      const rescheduled = !!p.startsAt && new Date(p.startsAt).getTime() !== s.startsAtDate.getTime();
      if (rescheduled && new Date(p.startsAt!).getTime() <= Date.now()) throw badRequest("Choose a time in the future.");
      if (p.status === "COMPLETED" && s.startsAtDate.getTime() > Date.now()) throw badRequest("A session cannot be completed before it starts.");
      const title = p.title ?? s.title;
      await sessionsRepo2.update(pool, id, { title, startsAt, durationMin: p.durationMin ?? s.durationMin, agenda: p.agenda ?? s.agenda, status: p.status ?? "SCHEDULED",
        joinUrl: p.joinUrl ?? s.joinUrl, provider: p.joinUrl ? "custom" : s.videoProvider });
      if (p.status === "CANCELLED") await notifier.notify({ userId: s.clientId, type: "session_cancelled", title: `Session cancelled: ${title}`, body: fmtWhen(s.startsAt), dedupeKey: `session-cancelled:${id}` });
      else if (rescheduled) await notifier.notify({ userId: s.clientId, type: "session_rescheduled", title: `Session rescheduled: ${title}`, body: `Now ${fmtWhen(startsAt)}`, dedupeKey: `session-rescheduled:${id}:${new Date(startsAt).toISOString()}` });
      return view((await sessionsRepo2.get(pool, id))!, trainer.id);
    },
    async notes(userId: number, id: number) {
      await ownedByTrainer(userId, id);
      const n = await sessionsRepo2.notes(pool, id);
      return { discussion: n?.discussion ?? "", exercises: n?.exercises ?? "", observations: n?.observations ?? "", followUp: n?.follow_up ?? "", nextFocus: n?.next_focus ?? "", updatedAt: n?.updated_at ?? null };
    },
    async saveNotes(userId: number, id: number, n: Record<string, string>) { await ownedByTrainer(userId, id); await sessionsRepo2.upsertNotes(pool, id, userId, n); return this.notes(userId, id); },
  };
};
