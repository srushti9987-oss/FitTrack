import type { Db } from "../db";
import { sessionsByExercise } from "../domain/progression";
import { type Ex, type LastPerformance, recommend } from "../domain/recommendation";
import { notFound } from "../errors";
import { exercisesRepo } from "../repositories/exercises";
import { profilesRepo } from "../repositories/profiles";
import { workoutsRepo } from "../repositories/workouts";
import { addDays, mondayOf } from "./stats";

/** Which catalogue equipment each profile setting can actually use. */
const USABLE: Record<string, string[] | null> = { full_gym: null, home_dumbbells: ["dumbbell", "bodyweight"], bodyweight: ["bodyweight"] };

export const planService = (pool: Db) => {
  const api = {
  /** Gathers profile + history, then hands off to the pure recommendation engine. */
  async build(userId: number, today: string) {
    const profile = await profilesRepo.get(pool, userId);
    if (!profile) throw notFound("Profile not found.");
    const [catalogue, entries, workoutsLast14d] = await Promise.all([
      exercisesRepo.all(pool), workoutsRepo.entriesSince(pool, userId, addDays(today, -180)), workoutsRepo.countSince(pool, userId, addDays(today, -14)),
    ]);
    const usable = USABLE[profile.equipment] ?? null;
    const exercises: Ex[] = usable ? catalogue.filter((e: Ex) => usable.includes(e.equipment)) : catalogue;
    const history = sessionsByExercise(entries);
    const last: Record<number, LastPerformance> = {};
    for (const [id, sessions] of Object.entries(history)) {
      const s0 = sessions[0];
      last[Number(id)] = { weightKg: s0.weightKg, reps: s0.reps, daysAgo: Math.round((Date.parse(today) - Date.parse(s0.date)) / 864e5) };
    }
    const plan = recommend({ goal: profile.goal, experience: profile.experience, daysPerWeek: profile.daysPerWeek, sessionMinutes: profile.sessionMinutes, exercises, last, history, workoutsLast14d });
    return { ...plan, basedOn: { goal: profile.goal, experience: profile.experience, daysPerWeek: profile.daysPerWeek, sessionMinutes: profile.sessionMinutes, equipment: profile.equipment, workoutsLast14d, exercisesWithHistory: Object.keys(last).length }, history };
  },

  async generate(userId: number, today = new Date().toISOString().slice(0, 10)) { const { history: _h, ...plan } = await api.build(userId, today); return plan; },

  /**
   * Today's session: the plan's sessions are done in rotation, so the next one is (workouts logged since Monday) mod (sessions per week).
   * Each exercise carries its recommendation, the reasoning and the user's recent sessions.
   */
  async today(userId: number, today = new Date().toISOString().slice(0, 10)) {
    const { history, ...plan } = await api.build(userId, today);
    const [doneThisWeek, dates] = await Promise.all([workoutsRepo.countSince(pool, userId, mondayOf(today)), workoutsRepo.datesAll(pool, userId)]);
    const index = doneThisWeek % plan.sessions.length; const session = plan.sessions[index];
    return {
      date: today, sessionNumber: index + 1, sessionsPerWeek: plan.sessions.length, doneThisWeek, alreadyLoggedToday: dates.includes(today),
      name: session.name, focus: session.focus, adaptation: plan.adaptation, notes: plan.notes, basedOn: plan.basedOn,
      exercises: session.exercises.map((e) => ({ ...e, previous: (history[e.exerciseId] ?? []).slice(0, 3) })),
    };
  },
  };
  return api;
};
