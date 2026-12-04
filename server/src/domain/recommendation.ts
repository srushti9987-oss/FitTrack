import type { Goal, Level, Muscle } from "../types";
import { type Explanation, progress, type SessionPerf } from "./progression";

export interface Ex { id: number; name: string; muscleGroup: Muscle; difficulty: Level; isCompound: boolean; equipment: string; }
export interface LastPerformance { weightKg: number; reps: number; daysAgo: number; }
export interface RecInput {
  goal: Goal; experience: Level; daysPerWeek: number; sessionMinutes: number;
  exercises: Ex[]; last: Record<number, LastPerformance>; workoutsLast14d: number;
  /** Optional richer history (newest first) per exercise; when absent the engine only knows the last session. */
  history?: Record<number, SessionPerf[]>;
}
export interface PlannedExercise {
  exerciseId: number; name: string; muscleGroup: Muscle; sets: number; repRange: [number, number];
  targetReps: number; weightKg: number | null; score: number; reason: string;
  explanation: Explanation;
}
export interface PlannedSession { name: string; focus: Muscle[]; exercises: PlannedExercise[]; }
export interface Plan { split: string; adaptation: "ease" | "maintain" | "push"; notes: string[]; sessions: PlannedSession[]; }

const RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };
const FULL: Muscle[] = ["legs", "chest", "back", "shoulders", "core"];
const UPPER: Muscle[] = ["chest", "back", "shoulders", "arms"];
const LOWER: Muscle[] = ["legs", "core"];
const PUSH: Muscle[] = ["chest", "shoulders", "arms"];
const PULL: Muscle[] = ["back", "arms", "core"];

const s = (name: string, focus: Muscle[]) => ({ name, focus });
const SPLITS: Record<number, { name: string; sessions: { name: string; focus: Muscle[] }[] }> = {
  1: { name: "Full body", sessions: [s("Full body", FULL)] },
  2: { name: "Full body x2", sessions: [s("Full body A", FULL), s("Full body B", FULL)] },
  3: { name: "Full body x3", sessions: [s("Full body A", FULL), s("Full body B", FULL), s("Full body C", FULL)] },
  4: { name: "Upper / Lower", sessions: [s("Upper A", UPPER), s("Lower A", LOWER), s("Upper B", UPPER), s("Lower B", LOWER)] },
  5: { name: "Push / Pull / Legs + Upper / Lower", sessions: [s("Push", PUSH), s("Pull", PULL), s("Legs", LOWER), s("Upper", UPPER), s("Lower", LOWER)] },
  6: { name: "Push / Pull / Legs x2", sessions: [s("Push A", PUSH), s("Pull A", PULL), s("Legs A", LOWER), s("Push B", PUSH), s("Pull B", PULL), s("Legs B", LOWER)] },
};

const BASE_RX: Record<Goal, { sets: number; lo: number; hi: number }> = {
  strength: { sets: 4, lo: 3, hi: 5 },
  build_muscle: { sets: 3, lo: 8, hi: 12 },
  lose_fat: { sets: 3, lo: 12, hi: 15 },
  maintain: { sets: 3, lo: 8, hi: 10 },
};
const round2_5 = (n: number) => Math.round(n / 2.5) * 2.5;

/** Higher score = better pick for this session. Every term is explainable. */
export function scoreExercise(ex: Ex, i: RecInput, usedInPlan: Set<number>): number {
  let score = 0;
  if (ex.isCompound) score += i.goal === "strength" ? 3 : i.goal === "build_muscle" ? 2 : 1.5;
  const gap = RANK[ex.difficulty] - RANK[i.experience];
  score += gap > 0 ? -4 * gap : 0.5 * gap;                       // too hard is penalised heavily, too easy lightly
  const daysSince = i.last[ex.id]?.daysAgo ?? 30;
  score += (Math.min(daysSince, 14) / 14) * 2;                   // favour exercises you haven't done lately
  if (usedInPlan.has(ex.id)) score -= 3;                         // variety across the week
  return Math.round(score * 100) / 100;
}

export function adaptation(i: RecInput): Plan["adaptation"] {
  const hasHistory = Object.keys(i.last).length > 0;
  if (!hasHistory) return "maintain";
  const completion = i.workoutsLast14d / (i.daysPerWeek * 2);
  return completion < 0.5 ? "ease" : completion >= 1 ? "push" : "maintain";
}

/** Progressive overload: decide next weight/reps from the logged history (rules live in progression.ts). */
export function prescribe(ex: Ex, i: RecInput, mode: Plan["adaptation"]): Pick<PlannedExercise, "sets" | "repRange" | "targetReps" | "weightKg" | "reason" | "explanation"> {
  const rx = !ex.isCompound && i.goal === "strength" ? BASE_RX.build_muscle : BASE_RX[i.goal];
  const baseSets = i.experience === "beginner" ? Math.min(rx.sets, 3) : rx.sets;
  let sets = baseSets;
  if (mode === "ease") sets = Math.max(2, sets - 1);
  if (mode === "push") sets = Math.min(5, sets + 1);
  const last = i.last[ex.id];
  // Without per-session history we only know the last weight x reps, so assume the planned sets were completed.
  const sessions = i.history?.[ex.id] ?? (last ? [{ date: "", sets: baseSets, reps: last.reps, weightKg: last.weightKg }] : []);
  const p = progress({
    exerciseName: ex.name, muscleGroup: ex.muscleGroup, goal: i.goal, experience: i.experience, sessions, daysSinceLast: last?.daysAgo ?? null,
    adherence: { workoutsLast14d: i.workoutsLast14d, expected: Math.round(i.daysPerWeek * 2), low: mode === "ease" }, rx: { sets: baseSets, lo: rx.lo, hi: rx.hi },
  });
  return { sets, repRange: p.repRange, targetReps: p.targetReps, weightKg: p.weightKg, reason: p.explanation.reason, explanation: p.explanation };
}

export function recommend(i: RecInput): Plan {
  const days = Math.min(6, Math.max(1, Math.round(i.daysPerWeek)));
  const split = SPLITS[days];
  const mode = adaptation(i);
  const perExercise = i.goal === "strength" ? 12 : 10;
  let count = Math.min(8, Math.max(3, Math.floor(i.sessionMinutes / perExercise)));
  if (mode === "ease") count = Math.max(3, count - 1);

  const used = new Set<number>();
  const sessions: PlannedSession[] = split.sessions.map((sess) => {
    const pool = i.exercises.filter((e) => sess.focus.includes(e.muscleGroup));
    const picked: PlannedExercise[] = [];
    const chosen = new Set<number>();
    for (let n = 0, guard = 0; picked.length < count && guard < count * sess.focus.length + 10; n++, guard++) {
      const muscle = sess.focus[n % sess.focus.length];
      const best = pool.filter((e) => e.muscleGroup === muscle && !chosen.has(e.id))
        .map((e) => ({ e, score: scoreExercise(e, i, used) }))
        .sort((a, b) => b.score - a.score || a.e.id - b.e.id)[0];
      if (!best) continue;
      chosen.add(best.e.id);
      picked.push({ exerciseId: best.e.id, name: best.e.name, muscleGroup: best.e.muscleGroup, score: best.score, ...prescribe(best.e, i, mode) });
    }
    picked.sort((a, b) => Number(i.exercises.find((e) => e.id === b.exerciseId)!.isCompound) - Number(i.exercises.find((e) => e.id === a.exerciseId)!.isCompound));
    picked.forEach((p) => used.add(p.exerciseId));
    return { name: sess.name, focus: sess.focus, exercises: picked };
  });

  const notes = [`${split.name}: ${days} day${days > 1 ? "s" : ""} a week, about ${count} exercises per ${i.sessionMinutes}-minute session.`];
  if (mode === "ease") notes.push("You completed fewer than half of your planned sessions recently, so this plan has less volume to help you restart.");
  if (mode === "push") notes.push("You hit your weekly target, so this plan adds one set per exercise.");
  return { split: split.name, adaptation: mode, notes, sessions };
}
