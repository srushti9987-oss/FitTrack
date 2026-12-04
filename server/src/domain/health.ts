import type { Activity, Goal } from "../types";

export interface BodyProfile { age: number | null; sex: "male" | "female" | null; heightCm: number | null; weightKg: number | null; activityLevel: Activity; goal: Goal; }
export interface Metrics {
  bmi: number; bmiCategory: string; bmr: number; tdee: number; calorieTarget: number;
  proteinG: number; fatG: number; carbsG: number;
}

const ACTIVITY_FACTOR: Record<Activity, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

export const bmi = (kg: number, cm: number) => round(kg / (cm / 100) ** 2, 1);
export const bmiCategory = (v: number) => (v < 18.5 ? "Underweight" : v < 25 ? "Healthy weight" : v < 30 ? "Overweight" : "Obese");
/** Mifflin-St Jeor equation. */
export const bmr = (sex: "male" | "female", kg: number, cm: number, age: number) => round(10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161));
export const tdee = (bmrValue: number, activity: Activity) => round(bmrValue * ACTIVITY_FACTOR[activity]);

/** Goal adjusts TDEE; a floor stops aggressive cuts from going below a safe minimum. */
export function calorieTarget(tdeeValue: number, goal: Goal, sex: "male" | "female"): number {
  const delta: Record<Goal, number> = { lose_fat: -500, build_muscle: 300, maintain: 0, strength: 150 };
  const floor = sex === "male" ? 1500 : 1200;
  return Math.max(floor, round(tdeeValue + delta[goal]));
}

/** Returns null until age, sex, height and weight are all known. */
export function computeMetrics(p: BodyProfile): Metrics | null {
  if (!p.age || !p.sex || !p.heightCm || !p.weightKg) return null;
  const b = bmi(p.weightKg, p.heightCm);
  const base = bmr(p.sex, p.weightKg, p.heightCm, p.age);
  const t = tdee(base, p.activityLevel);
  const target = calorieTarget(t, p.goal, p.sex);
  const proteinG = round(p.weightKg * (p.goal === "maintain" ? 1.6 : 1.9));
  const fatG = round((target * 0.25) / 9);
  const carbsG = Math.max(0, round((target - proteinG * 4 - fatG * 9) / 4));
  return { bmi: b, bmiCategory: bmiCategory(b), bmr: base, tdee: t, calorieTarget: target, proteinG, fatG, carbsG };
}
