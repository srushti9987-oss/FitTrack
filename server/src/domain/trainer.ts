/** Pure trainer-dashboard rules. Every number is derived from stored workouts/food logs; nothing is estimated or invented. */

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);

/** Workouts in the last 14 days against two weeks of the client's planned days/week. Capped at 100. */
export const workoutAdherencePct = (workoutsLast14d: number, plannedPerWeek: number): number =>
  plannedPerWeek <= 0 ? 0 : Math.min(100, Math.round((workoutsLast14d / (plannedPerWeek * 2)) * 100));

/**
 * Share of LOGGED days (last 7) whose calories fell within 80–115% of target.
 * null when there is no target or nothing logged — absence of data is not "0% adherence".
 */
export function nutritionAdherencePct(dayCalories: number[], target: number | null): number | null {
  if (!target || dayCalories.length === 0) return null;
  const ok = dayCalories.filter((c) => c >= target * 0.8 && c <= target * 1.15).length;
  return Math.round((ok / dayCalories.length) * 100);
}

export interface AttentionInput {
  today: string; activeSince: string; lastWorkoutDate: string | null; workoutsLast14d: number; plannedPerWeek: number; lastFoodLogDate: string | null;
}
export function attention(i: AttentionInput): { needsAttention: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const activeDays = daysBetween(i.activeSince, i.today);
  if (i.lastWorkoutDate) {
    const gap = daysBetween(i.lastWorkoutDate, i.today);
    if (gap >= 7) reasons.push(`No workout in ${gap} days`);
  } else if (activeDays >= 7) reasons.push("No workouts logged yet");
  if (i.lastWorkoutDate && activeDays >= 14 && workoutAdherencePct(i.workoutsLast14d, i.plannedPerWeek) < 40 && !reasons.some((r) => r.startsWith("No workout in"))) reasons.push("Missed most planned sessions");
  // Only flag nutrition for people who log at all; never penalise someone who never started.
  if (i.lastFoodLogDate) { const gap = daysBetween(i.lastFoodLogDate, i.today); if (gap >= 5) reasons.push(`No nutrition logged in ${gap} days`); }
  return { needsAttention: reasons.length > 0, reasons };
}

export const mondayOf = (d: string) => { const dow = (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7; return addDays(d, -dow); };
