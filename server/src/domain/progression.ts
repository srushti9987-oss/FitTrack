import type { Goal, Level, Muscle } from "../types";
import { estimate1RM } from "./records";

/** One training day for one exercise (the heaviest logged entry that day). */
export interface SessionPerf { date: string; sets: number; reps: number; weightKg: number; }
export type Action = "start" | "increase" | "maintain" | "decrease" | "return";
export type RuleId = "no_history" | "long_layoff" | "short_layoff" | "met_target" | "met_target_low_adherence" | "incomplete_sets" | "below_range" | "below_range_repeated" | "in_range";

export interface ProgressionInput {
  exerciseName: string; muscleGroup: Muscle; goal: Goal; experience: Level;
  /** Newest first. */
  sessions: SessionPerf[];
  daysSinceLast: number | null;
  /** Sessions logged in the last 14 days vs. what the schedule asked for; `low` (under half) comes from the plan's adaptation rule. */
  adherence: { workoutsLast14d: number; expected: number; low: boolean };
  rx: { sets: number; lo: number; hi: number };
}
export interface Explanation {
  action: Action; rule: RuleId;
  /** What to do, in one sentence: "Increase Bench Press from 40 kg to 42.5 kg." */
  headline: string;
  /** Why, written from the stored numbers. */
  reason: string;
  /** The raw facts behind the decision, so the UI (and a reviewer) can verify it. */
  supporting: {
    lastSession: SessionPerf | null; recentSessions: SessionPerf[]; daysSinceLast: number | null;
    targetReps: number; repRange: [number, number]; recentVolumeKg: number;
    estimated1rm: { latest: number; previous: number | null; changePct: number | null } | null;
    adherence: { workoutsLast14d: number; expected: number; low: boolean };
  };
}
export interface Progression { action: Action; weightKg: number | null; repRange: [number, number]; targetReps: number; explanation: Explanation; }

export const roundPlate = (n: number) => Math.round(n / 2.5) * 2.5;
const kg = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} kg`;
const ago = (d: number | null) => (d === null ? "" : d === 0 ? " today" : d === 1 ? " yesterday" : ` ${d} days ago`);

/** Smallest sensible jump: lower-body lifts take 5 kg for beginners, everything else 2.5 kg. */
export const loadStep = (muscle: Muscle, experience: Level) => (muscle === "legs" && experience === "beginner" ? 5 : 2.5);

/**
 * Deterministic progressive-overload rules. No randomness, no model calls: the same history always gives the same answer,
 * and the explanation is assembled from the numbers that triggered the rule.
 *
 * Priority: no history > layoff > met target (blocked by low adherence) > below range > within range.
 */
export function progress(i: ProgressionInput): Progression {
  const { rx } = i; const repRange: [number, number] = [rx.lo, rx.hi];
  const last = i.sessions[0] ?? null; const prev = i.sessions[1] ?? null;
  const recent = i.sessions.slice(0, 3);
  const e = (w: SessionPerf) => estimate1RM(w.weightKg, w.reps);
  const supporting = (targetReps: number): Explanation["supporting"] => ({
    lastSession: last, recentSessions: recent, daysSinceLast: i.daysSinceLast, targetReps, repRange, adherence: i.adherence,
    recentVolumeKg: Math.round(recent.reduce((a, s) => a + s.sets * s.reps * s.weightKg, 0)),
    estimated1rm: last ? { latest: e(last), previous: prev ? e(prev) : null, changePct: prev && e(prev) > 0 ? Math.round(((e(last) - e(prev)) / e(prev)) * 1000) / 10 : null } : null,
  });
  const done = (action: Action, rule: RuleId, weightKg: number | null, targetReps: number, headline: string, reason: string): Progression =>
    ({ action, weightKg, repRange, targetReps, explanation: { action, rule, headline, reason, supporting: supporting(targetReps) } });
  const name = i.exerciseName;

  if (!last) return done("start", "no_history", null, rx.lo, `Start ${name} light.`, "You have not logged this exercise yet. Pick a weight you could lift for about 2 more reps than the target, then we will build from there.");

  const sessionText = `${last.sets} × ${last.reps} at ${kg(last.weightKg)}`;
  const gap = i.daysSinceLast ?? 0;

  // Returning after time away: go back to a load that is safe to rebuild from, never straight to a heavier one.
  if (gap >= 14) {
    const factor = gap >= 28 ? 0.85 : 0.9; const w = Math.min(last.weightKg, roundPlate(last.weightKg * factor));
    const rule: RuleId = gap >= 28 ? "long_layoff" : "short_layoff";
    return done("return", rule, w, rx.lo, `Restart ${name} at ${kg(w)} (was ${kg(last.weightKg)}).`,
      `Your last ${name} session was ${gap} days ago (${sessionText}). After a break of ${gap >= 28 ? "4+ weeks" : "2+ weeks"} we take about ${gap >= 28 ? 15 : 10}% off and rebuild instead of jumping back to your old load.`);
  }

  const lowAdherence = i.adherence.low;
  const metReps = last.reps >= rx.hi; const allSets = last.sets >= rx.sets;

  if (metReps && allSets) {
    if (lowAdherence) return done("maintain", "met_target_low_adherence", last.weightKg, rx.lo, `Keep ${name} at ${kg(last.weightKg)}.`,
      `You hit the target (${sessionText}), but you logged only ${i.adherence.workoutsLast14d} of ${i.adherence.expected} expected sessions in the last 14 days. We hold the weight until your routine is steady again rather than push harder.`);
    const step = loadStep(i.muscleGroup, i.experience); const w = roundPlate(last.weightKg + step);
    const streak = prev && prev.reps >= rx.hi && prev.sets >= rx.sets && prev.weightKg <= last.weightKg ? " It was also your target in the session before, so you are ready for more." : "";
    return done("increase", "met_target", w, rx.lo, `Increase ${name} from ${kg(last.weightKg)} to ${kg(w)}.`,
      `You completed ${sessionText} in your previous session${ago(i.daysSinceLast)}, meeting the target of ${rx.hi} reps for ${rx.sets} sets.${streak} Add ${kg(step)} and work in the ${rx.lo}–${rx.hi} rep range.`);
  }
  if (metReps && !allSets) return done("maintain", "incomplete_sets", last.weightKg, rx.hi, `Keep ${name} at ${kg(last.weightKg)}.`,
    `You reached ${last.reps} reps but logged ${last.sets} of ${rx.sets} sets (${sessionText}). Complete all ${rx.sets} sets at this weight before adding load.`);

  if (last.reps < rx.lo) {
    const repeated = !!prev && prev.reps < rx.lo && prev.weightKg >= last.weightKg;
    const w = Math.min(last.weightKg, roundPlate(last.weightKg * (repeated ? 0.9 : 0.925)));
    return done("decrease", repeated ? "below_range_repeated" : "below_range", w, rx.lo, `Reduce ${name} from ${kg(last.weightKg)} to ${kg(w)}.`,
      `You managed ${last.reps} reps (${sessionText}), under the ${rx.lo}–${rx.hi} range${repeated ? ` for the second session in a row at ${kg(prev!.weightKg)} or more` : ""}. Drop about ${repeated ? 10 : 7.5}% so every set lands inside the range, then build back up.`);
  }

  const target = Math.min(rx.hi, last.reps + 1);
  return done("maintain", "in_range", last.weightKg, target, `Keep ${name} at ${kg(last.weightKg)}.`,
    `You did ${sessionText}, inside the ${rx.lo}–${rx.hi} range but short of ${rx.hi} reps. Stay at this weight and aim for ${target} reps; weight goes up once you reach ${rx.hi} on all ${rx.sets} sets.`);
}

/** Collapses raw entries into one SessionPerf per exercise per day (heaviest entry wins), newest first. */
export function sessionsByExercise(entries: { exerciseId: number; date: string; sets: number; reps: number; weightKg: number }[]): Record<number, SessionPerf[]> {
  const best = new Map<string, SessionPerf & { exerciseId: number }>();
  for (const x of entries) {
    const k = `${x.exerciseId}|${x.date}`; const cur = best.get(k);
    if (!cur || x.weightKg > cur.weightKg || (x.weightKg === cur.weightKg && x.reps > cur.reps)) best.set(k, { exerciseId: x.exerciseId, date: x.date, sets: x.sets, reps: x.reps, weightKg: x.weightKg });
  }
  const out: Record<number, SessionPerf[]> = {};
  for (const { exerciseId, ...s } of [...best.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) (out[exerciseId] ??= []).push(s);
  return out;
}
