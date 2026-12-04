import crypto from "node:crypto";
import { config } from "../config";
import { type Db, withTx } from "../db";
import { addDays, attention, mondayOf, nutritionAdherencePct, workoutAdherencePct } from "../domain/trainer";
import { computeMetrics } from "../domain/health";
import { estimate1RM } from "../domain/records";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors";
import { logger } from "../logger";
import { templates } from "../mail/mailer";
import { profilesRepo } from "../repositories/profiles";
import { recordsRepo } from "../repositories/records";
import { trainerRepo } from "../repositories/trainer";
import { usersRepo } from "../repositories/users";
import { workoutsRepo } from "../repositories/workouts";
import type { Shared } from ".";
import type { PlanInput } from "../validation/trainer";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const INVITE_DAYS = 14;
const RESEND_COOLDOWN_MS = 60_000;
const utcToday = () => new Date().toISOString().slice(0, 10);
const maskEmail = (e: string) => { const [l, d] = e.split("@"); return `${l.slice(0, 1)}${"*".repeat(Math.max(1, l.length - 1))}@${d}`; };

export const trainerService = (pool: Db, shared: Shared) => {
  const { notifier, relations, entitlements, mailer } = shared;

  const newInviteToken = () => crypto.randomBytes(32).toString("base64url");
  const sendInvite = async (trainerName: string, email: string, token: string) => {
    try { await mailer.send({ to: email, ...templates.trainerInvite(trainerName, token) }); } catch (err) { logger.error({ err: (err as Error).message }, "invite email failed"); }
  };

  /** One row per relationship, enriched with adherence computed from stored data only. */
  async function listClients(trainerId: number, f: { status: string; q?: string; attention?: string; today?: string }) {
    const today = f.today ?? utcToday();
    const rows = await trainerRepo.trainerListRows(pool, trainerId, f.status);
    const ids = rows.filter((r) => r.status === "ACTIVE" && r.client_id).map((r) => r.client_id as number);
    const [wk, food, lastFood] = await Promise.all([
      trainerRepo.workoutActivity(pool, ids, addDays(today, -13)), trainerRepo.foodDays(pool, ids, addDays(today, -6)), trainerRepo.lastFoodLog(pool, ids),
    ]);
    let items = rows.map((r) => {
      const active = r.status === "ACTIVE" && r.client_id;
      const base = { relId: r.id as number, status: r.status as string, clientId: (r.client_id ?? null) as number | null, name: (r.name ?? null) as string | null, email: (r.email ?? r.invite_email) as string, invitedAt: r.created_at };
      if (!active) return { ...base, goal: null, lastWorkoutDate: null, workoutsLast14d: 0, plannedPerWeek: null, workoutAdherencePct: null, nutritionAdherencePct: null, needsAttention: false, attentionReasons: [] as string[] };
      const w = wk.find((x) => x.userId === r.client_id);
      const target = computeMetrics({ age: r.age, sex: r.sex, heightCm: r.height_cm == null ? null : Number(r.height_cm), weightKg: r.weight_kg == null ? null : Number(r.weight_kg), activityLevel: r.activity_level, goal: r.goal })?.calorieTarget ?? null;
      const att = attention({ today, activeSince: String(new Date(r.accepted_at ?? r.created_at).toISOString()).slice(0, 10), lastWorkoutDate: w?.lastOn ?? null, workoutsLast14d: w?.recent ?? 0, plannedPerWeek: r.days_per_week, lastFoodLogDate: lastFood.find((x) => x.userId === r.client_id)?.lastOn ?? null });
      return { ...base, goal: r.goal as string, lastWorkoutDate: w?.lastOn ?? null, workoutsLast14d: w?.recent ?? 0, plannedPerWeek: r.days_per_week as number,
        workoutAdherencePct: workoutAdherencePct(w?.recent ?? 0, r.days_per_week), nutritionAdherencePct: nutritionAdherencePct(food.filter((x) => x.userId === r.client_id).map((x) => x.calories), target),
        needsAttention: att.needsAttention, attentionReasons: att.reasons };
    });
    if (f.q) { const q = f.q.toLowerCase(); items = items.filter((i) => `${i.name ?? ""} ${i.email}`.toLowerCase().includes(q)); }
    if (f.attention === "1") items = items.filter((i) => i.needsAttention);
    return items;
  }

  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

  async function plansWithBody(headers: any[], today = utcToday()) {
    const body = await trainerRepo.planBody(pool, headers.map((h) => h.id));
    const allDays = headers.flatMap((h) => body.get(h.id) ?? []);
    const done = await trainerRepo.completions(pool, allDays.map((d) => d.id));
    const monday = mondayOf(today);
    return headers.map((h) => ({
      id: h.id as number, name: h.name as string, description: h.description as string, status: h.status as string, clientId: (h.client_id ?? null) as number | null, trainer: h.trainer as string | undefined,
      days: (body.get(h.id) ?? []).map((d) => {
        const mine = done.filter((c) => c.dayId === d.id);
        return { ...d, timesCompleted: mine.length, lastCompletedOn: mine.length ? mine[mine.length - 1].date : null, completedThisWeek: mine.some((c) => c.date >= monday) };
      }),
    }));
  }
  const assertExercises = async (p: PlanInput) => {
    const ids = [...new Set(p.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)))];
    if ((await trainerRepo.exerciseCount(pool, ids)) !== ids.length) throw badRequest("One or more exercises do not exist.");
  };
  const ownTemplate = async (trainerId: number, id: number) => {
    const h = await trainerRepo.planHeader(pool, id);
    if (!h || h.trainer_id !== trainerId || h.client_id !== null || h.status !== "ACTIVE") throw notFound("Plan not found.");
    return h;
  };

  return {
    listClients,

    async invite(trainer: { id: number; name: string }, email: string) {
      if (email === (await usersRepo.findById(pool, trainer.id)).email) throw badRequest("You cannot invite yourself.");
      if (await trainerRepo.findOpenInvite(pool, trainer.id, email)) throw conflict("You already have an invitation or active relationship with this email.");
      await entitlements.assertClientSlot(trainer.id);
      const token = newInviteToken();
      const relId = await trainerRepo.insertInvite(pool, trainer.id, email, sha256(token), INVITE_DAYS);
      await sendInvite(trainer.name, email, token);
      const existing = await usersRepo.findByEmail(pool, email);
      if (existing) await notifier.notify({ userId: existing.id, type: "trainer_invite", title: `${trainer.name} invited you to train together`, body: "Review the invitation to connect with your trainer.", link: "/invite", dedupeKey: `invite:${relId}` });
      return { relId, status: "PENDING" as const, email };
    },
    async resend(trainer: { id: number; name: string }, relId: number) {
      const r = await trainerRepo.rel(pool, trainer.id, relId);
      if (!r) throw notFound("Invitation not found.");
      if (r.status !== "PENDING") throw badRequest("Only pending invitations can be resent.");
      const exp = await trainerRepo.lastInviteAt(pool, relId);
      // expiry is created_at-of-token + 14d, so "sent less than a minute ago" == expiry within 14d and 1min of now
      if (exp && exp.getTime() - Date.now() > INVITE_DAYS * 86_400_000 - RESEND_COOLDOWN_MS) throw new AppError(429, "Please wait a minute before resending.", "rate_limited");
      const token = newInviteToken();
      await trainerRepo.setToken(pool, relId, sha256(token), INVITE_DAYS);
      await sendInvite(trainer.name, r.invite_email, token);
    },
    async revoke(trainerId: number, relId: number) {
      const r = await trainerRepo.rel(pool, trainerId, relId);
      if (!r || r.status === "REVOKED") throw notFound("Relationship not found.");
      await trainerRepo.revoke(pool, relId);
    },

    async overview(trainerId: number, today = utcToday()) {
      const clients = await listClients(trainerId, { status: "all", today });
      const active = clients.filter((c) => c.status === "ACTIVE");
      const needing = active.filter((c) => c.needsAttention);
      const ids = active.map((c) => c.clientId as number);
      return {
        totalClients: active.length, pendingInvites: clients.filter((c) => c.status === "PENDING").length,
        needingAttention: { count: needing.length, items: needing.slice(0, 5) },
        upcomingSessions: await trainerRepo.upcomingSessions(pool, trainerId, 5),
        recentActivity: await trainerRepo.recentWorkouts(pool, ids, 10),
        avgWorkoutAdherencePct: avg(active.map((c) => c.workoutAdherencePct)), avgNutritionAdherencePct: avg(active.map((c) => c.nutritionAdherencePct)),
      };
    },

    // ---- one client's data: every call proves the ACTIVE relationship first ----
    async client(trainerId: number, clientId: number) {
      await relations.assertActive(trainerId, clientId);
      const p = await trainerRepo.clientProfile(pool, clientId);
      const profile = await profilesRepo.get(pool, clientId);
      const metrics = profile ? computeMetrics(profile) : null;
      const since = (await pool.query("SELECT accepted_at FROM trainer_clients WHERE trainer_id = $1 AND client_id = $2 AND status = 'ACTIVE'", [trainerId, clientId])).rows[0]?.accepted_at;
      return { clientId, name: p.name as string, email: p.email as string, activeSince: since, profile, metrics };
    },
    async clientWorkouts(trainerId: number, clientId: number, page: number, limit: number) {
      await relations.assertActive(trainerId, clientId);
      const { rows, total } = await workoutsRepo.list(pool, clientId, { offset: (page - 1) * limit, limit });
      const entries = await workoutsRepo.entriesFor(pool, rows.map((r) => r.id));
      return { items: rows.map((w) => ({ ...w, entries: entries.filter((e) => e.workoutId === w.id) })), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
    },
    async clientNutrition(trainerId: number, clientId: number, today = utcToday()) {
      await relations.assertActive(trainerId, clientId);
      const profile = await profilesRepo.get(pool, clientId);
      const m = profile ? computeMetrics(profile) : null;
      const days = await trainerRepo.foodByDay(pool, clientId, addDays(today, -13));
      return { target: m ? { calories: m.calorieTarget, proteinG: m.proteinG, carbsG: m.carbsG, fatG: m.fatG } : null, days, adherencePct: nutritionAdherencePct(days.filter((d) => d.date >= addDays(today, -6)).map((d) => d.calories), m?.calorieTarget ?? null) };
    },
    async clientProgress(trainerId: number, clientId: number) {
      await relations.assertActive(trainerId, clientId);
      const records = await recordsRepo.list(pool, clientId);
      const strength = [];
      for (const r of [...records].sort((a, b) => b.estimated1rm - a.estimated1rm).slice(0, 5)) {
        const byDate = new Map<string, number>();
        for (const s of await workoutsRepo.progress(pool, clientId, r.exerciseId)) byDate.set(s.date, Math.max(byDate.get(s.date) ?? 0, estimate1RM(s.weightKg, s.reps)));
        strength.push({ exerciseId: r.exerciseId, exercise: r.exercise, series: [...byDate].map(([date, e1rm]) => ({ date, e1rm })) });
      }
      return { weights: await trainerRepo.weights(pool, clientId), records, strength };
    },
    async notes(trainerId: number, clientId: number) { await relations.assertActive(trainerId, clientId); return { items: await trainerRepo.notes(pool, trainerId, clientId) }; },
    async addNote(trainerId: number, clientId: number, body: string) { await relations.assertActive(trainerId, clientId); return trainerRepo.addNote(pool, trainerId, clientId, body); },
    async deleteNote(trainerId: number, clientId: number, noteId: number) {
      await relations.assertActive(trainerId, clientId);
      if (!(await trainerRepo.deleteNote(pool, trainerId, clientId, noteId))) throw notFound("Note not found.");
    },

    // ---- plans (trainer) ----
    async listTemplates(trainerId: number) { return { items: await plansWithBody(await trainerRepo.plansOfTrainer(pool, trainerId, null)) }; },
    async getTemplate(trainerId: number, id: number) { const h = await ownTemplate(trainerId, id); return (await plansWithBody([h]))[0]; },
    async createTemplate(trainerId: number, p: PlanInput) {
      await assertExercises(p);
      const id = await withTx(pool, (db) => trainerRepo.insertPlan(db, trainerId, null, null, p));
      return (await plansWithBody([await trainerRepo.planHeader(pool, id)]))[0];
    },
    async updateTemplate(trainerId: number, id: number, p: PlanInput) {
      await ownTemplate(trainerId, id); await assertExercises(p);
      await withTx(pool, (db) => trainerRepo.replaceDays(db, id, p));
      return (await plansWithBody([await trainerRepo.planHeader(pool, id)]))[0];
    },
    async archivePlan(trainerId: number, id: number) {
      const h = await trainerRepo.planHeader(pool, id);
      if (!h || h.trainer_id !== trainerId) throw notFound("Plan not found.");
      await trainerRepo.archivePlan(pool, id);
    },
    async assign(trainer: { id: number; name: string }, templateId: number, clientId: number) {
      await relations.assertActive(trainer.id, clientId);
      const tpl = await ownTemplate(trainer.id, templateId);
      const body = (await trainerRepo.planBody(pool, [templateId])).get(templateId) ?? [];
      const input: PlanInput = { name: tpl.name, description: tpl.description, days: body.map((d) => ({ name: d.name, exercises: d.exercises.map((e: any) => ({ exerciseId: e.exerciseId, sets: e.sets, reps: e.reps, weightKg: e.weightKg, restSec: e.restSec, instructions: e.instructions })) })) };
      const newId = await withTx(pool, (db) => trainerRepo.insertPlan(db, trainer.id, clientId, templateId, input));
      await notifier.notify({ userId: clientId, type: "plan_assigned", title: `${trainer.name} assigned you a workout plan`, body: tpl.name, link: `/plans/${newId}`, dedupeKey: `plan:${newId}` });
      return (await plansWithBody([await trainerRepo.planHeader(pool, newId)]))[0];
    },
    async clientPlans(trainerId: number, clientId: number, today?: string) {
      await relations.assertActive(trainerId, clientId);
      const headers = (await trainerRepo.plansOfClient(pool, clientId)).filter((h) => h.trainer_id === trainerId);
      return { items: await plansWithBody(headers, today) };
    },

    // ---- client side ----
    async invitationPreview(token: string) {
      const r = await trainerRepo.byTokenHash(pool, sha256(token));
      if (!r || r.status !== "PENDING" || !r.live) throw notFound("This invitation is not valid.");
      return { trainerName: r.trainer_name as string, maskedEmail: maskEmail(r.invite_email) };
    },
    async myInvitations(userId: number) {
      const u = await usersRepo.findById(pool, userId);
      if (!u.email_verified_at) return { items: [], needsVerification: true };
      return { items: (await trainerRepo.pendingFor(pool, u.email)).map((r) => ({ relId: r.id as number, trainerName: r.trainer_name as string, invitedAt: r.created_at })), needsVerification: false };
    },
    async accept(userId: number, by: { token?: string; relId?: number }) {
      const u = await usersRepo.findById(pool, userId);
      if (!u.email_verified_at) throw Object.assign(forbidden("Verify your email address before accepting an invitation."), { code: "email_not_verified" });
      const r = by.token ? await trainerRepo.byTokenHash(pool, sha256(by.token)) : await trainerRepo.byId(pool, by.relId!);
      if (!r || r.status !== "PENDING" || !r.live) throw notFound("This invitation is not valid or has expired.");
      // The invite is addressed to an email; only the owner of that (verified) email may accept it.
      if (r.invite_email !== u.email) throw forbidden("This invitation was sent to a different email address. Log in with the invited address.");
      if (r.trainer_id === userId) throw badRequest("You cannot accept your own invitation.");
      if (!(await trainerRepo.accept(pool, r.id, userId))) throw conflict("This invitation was already used.");
      await notifier.notify({ userId: r.trainer_id, type: "invite_accepted", title: `${u.name} accepted your invitation`, link: `/trainer/clients/${userId}`, dedupeKey: `invite-accepted:${r.id}` });
      return { relId: r.id as number, trainerName: r.trainer_name as string };
    },
    async decline(userId: number, relId: number) {
      const u = await usersRepo.findById(pool, userId);
      const r = await trainerRepo.byId(pool, relId);
      if (!r || r.status !== "PENDING" || r.invite_email !== u.email) throw notFound("Invitation not found.");
      await trainerRepo.revoke(pool, relId);
    },
    async myTrainers(clientId: number) { return { items: (await trainerRepo.trainersOf(pool, clientId)).map((r) => ({ relId: r.id as number, trainerId: r.trainer_id as number, name: r.name as string, since: r.accepted_at })) }; },
    async leaveTrainer(clientId: number, relId: number) {
      const r = await trainerRepo.relForClient(pool, clientId, relId);
      if (!r || r.status !== "ACTIVE") throw notFound("Relationship not found.");
      await trainerRepo.revoke(pool, relId);
    },
    async assignedPlans(clientId: number, today?: string) { return { items: await plansWithBody(await trainerRepo.plansOfClient(pool, clientId), today) }; },
    async assignedPlan(clientId: number, id: number, today?: string) {
      const h = (await trainerRepo.plansOfClient(pool, clientId)).find((p) => p.id === id);
      if (!h) throw notFound("Plan not found.");
      return (await plansWithBody([h], today))[0];
    },
    async planDay(clientId: number, dayId: number) {
      const d = await trainerRepo.dayForClient(pool, dayId, clientId);
      if (!d) throw notFound("Plan day not found.");
      const exercises = ((await trainerRepo.planBody(pool, [d.plan_id])).get(d.plan_id) ?? []).find((x) => x.id === dayId)?.exercises ?? [];
      return { planId: d.plan_id as number, planName: d.plan_name as string, dayId, dayName: d.name as string, exercises };
    },
  };
};
export type TrainerService = ReturnType<typeof trainerService>;
