/** Epley formula: estimated one-rep max. A single rep is its own 1RM. */
export const estimate1RM = (weightKg: number, reps: number): number =>
  reps <= 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;

export interface SetLog { workoutId: number; date: string; weightKg: number; reps: number; }
export interface Record1RM { weightKg: number; reps: number; estimated1rm: number; achievedOn: string; }

/** Best set by estimated 1RM; ties go to the earliest date (first time you did it). */
export function bestRecord(sets: SetLog[]): Record1RM | null {
  let best: Record1RM | null = null;
  for (const s of sets) {
    const e = estimate1RM(s.weightKg, s.reps);
    if (!best || e > best.estimated1rm || (e === best.estimated1rm && s.date < best.achievedOn)) {
      best = { weightKg: s.weightKg, reps: s.reps, estimated1rm: e, achievedOn: s.date };
    }
  }
  return best;
}

export interface PrEvent extends Record1RM { previousBest: number | null; }
/** Every time the estimated 1RM went up, oldest first. Derived from the sets, so it can never go stale after an edit or delete. */
export function prHistory(sets: SetLog[]): PrEvent[] {
  const out: PrEvent[] = []; let top = 0;
  for (const s of [...sets].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.workoutId - b.workoutId))) {
    const e = estimate1RM(s.weightKg, s.reps);
    if (e > top) { out.push({ weightKg: s.weightKg, reps: s.reps, estimated1rm: e, achievedOn: s.date, previousBest: top || null }); top = e; }
  }
  return out;
}
