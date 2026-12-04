import type { Db } from "../db";
import { estimate1RM, prHistory } from "../domain/records";
import { sessionsByExercise } from "../domain/progression";
import { notFound } from "../errors";
import { exercisesRepo } from "../repositories/exercises";
import { recordsRepo } from "../repositories/records";
import { workoutsRepo } from "../repositories/workouts";

export const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const mondayOf = (s: string) => addDays(s, -((new Date(s + "T00:00:00Z").getUTCDay() + 6) % 7));
const utcToday = () => new Date().toISOString().slice(0, 10);

export const statsService = (pool: Db) => ({
  async summary(userId: number, today = utcToday()) {
    const [totals, volume, dates, records] = await Promise.all([workoutsRepo.totals(pool, userId), workoutsRepo.totalVolume(pool, userId), workoutsRepo.datesAll(pool, userId), recordsRepo.list(pool, userId)]);
    const days = new Set(dates);
    let d = days.has(today) ? today : addDays(today, -1), streak = 0;
    while (days.has(d)) { streak++; d = addDays(d, -1); }
    const thisWeek = await workoutsRepo.countSince(pool, userId, mondayOf(today));
    return { totalWorkouts: totals.count, avgMinutes: totals.avgMinutes, totalVolumeKg: Math.round(volume), streak, workoutsThisWeek: thisWeek, personalRecords: records.length, topRecords: records.slice(0, 4) };
  },
  /** Training volume (sets x reps x kg) per week for the last 8 weeks. */
  async weekly(userId: number, today = utcToday()) {
    const first = addDays(mondayOf(today), -49);
    const entries = await workoutsRepo.entriesSince(pool, userId, first);
    const weeks = Array.from({ length: 8 }, (_, i) => ({ weekStart: addDays(first, i * 7), volumeKg: 0, sets: 0 }));
    for (const e of entries) { const w = weeks.find((x) => x.weekStart === mondayOf(e.date)); if (w) { w.volumeKg += e.sets * e.reps * e.weightKg; w.sets += e.sets; } }
    return weeks.map((w) => ({ ...w, volumeKg: Math.round(w.volumeKg) }));
  },
  /** Best estimated 1RM per training day for one exercise. */
  async progress(userId: number, exerciseId: number) {
    const best = new Map<string, number>();
    for (const r of await workoutsRepo.progress(pool, userId, exerciseId)) best.set(r.date, Math.max(best.get(r.date) ?? 0, estimate1RM(r.weightKg, r.reps)));
    return [...best.entries()].map(([date, estimated1rm]) => ({ date, estimated1rm }));
  },
  /** Everything about one exercise for this user: recent sessions, bests, volume and the PR timeline. Always derived from the logged sets. */
  async exerciseSummary(userId: number, exerciseId: number) {
    const ex = await exercisesRepo.find(pool, exerciseId);
    if (!ex) throw notFound("Exercise not found.");
    const sets = await workoutsRepo.setsFor(pool, userId, [exerciseId]);
    const mine = await workoutsRepo.entriesForExercise(pool, userId, exerciseId);
    const bySession = sessionsByExercise(mine)[exerciseId] ?? [];
    const records = (await recordsRepo.list(pool, userId, [exerciseId]))[0] ?? null;
    return {
      exercise: ex,
      recentSessions: bySession.slice(0, 10).map((x) => ({ ...x, volumeKg: Math.round(x.sets * x.reps * x.weightKg), estimated1rm: estimate1RM(x.weightKg, x.reps) })),
      bestWeightKg: sets.length ? Math.max(...sets.map((x) => x.weightKg)) : null,
      bestReps: sets.length ? Math.max(...sets.map((x) => x.reps)) : null,
      totalVolumeKg: Math.round(mine.reduce((a, e) => a + e.sets * e.reps * e.weightKg, 0)),
      totalSessions: new Set(mine.map((e) => e.date)).size,
      record: records,
      prHistory: prHistory(sets),
    };
  },
  async muscles(userId: number, today = utcToday()) {
    const by: Record<string, number> = {};
    for (const e of await workoutsRepo.entriesSince(pool, userId, addDays(today, -30))) by[e.muscleGroup] = (by[e.muscleGroup] ?? 0) + e.sets * e.reps * e.weightKg;
    return Object.entries(by).map(([muscleGroup, volumeKg]) => ({ muscleGroup, volumeKg: Math.round(volumeKg) })).sort((a, b) => b.volumeKg - a.volumeKg);
  },
});
