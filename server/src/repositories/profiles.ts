import type { Queryable } from "../db";

export interface ProfileRow {
  age: number | null; sex: "male" | "female" | null; heightCm: number | null; weightKg: number | null;
  activityLevel: any; goal: any; experience: any; daysPerWeek: number; sessionMinutes: number;
  diet: "any" | "vegetarian" | "eggetarian" | "vegan"; allergies: string; mealsPerDay: number; budgetInrPerDay: number | null; cookMinutes: number | null;
  equipment: "full_gym" | "home_dumbbells" | "bodyweight"; onboarded: boolean;
}
const map = (r: any): ProfileRow => ({
  age: r.age ?? null, sex: r.sex ?? null, heightCm: r.height_cm == null ? null : Number(r.height_cm), weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
  activityLevel: r.activity_level, goal: r.goal, experience: r.experience, daysPerWeek: r.days_per_week, sessionMinutes: r.session_minutes,
  diet: r.diet, allergies: r.allergies, mealsPerDay: r.meals_per_day, budgetInrPerDay: r.budget_inr_per_day ?? null, cookMinutes: r.cook_minutes ?? null, equipment: r.equipment, onboarded: !!r.onboarded_at,
});
export const profilesRepo = {
  createDefault: (db: Queryable, userId: number) => db.query("INSERT INTO profiles (user_id) VALUES ($1)", [userId]),
  get: async (db: Queryable, userId: number): Promise<ProfileRow | undefined> => {
    const r = (await db.query("SELECT * FROM profiles WHERE user_id = $1", [userId])).rows[0];
    return r && map(r);
  },
  update: async (db: Queryable, userId: number, p: ProfileRow) => {
    await db.query(
      `UPDATE profiles SET age=$2, sex=$3, height_cm=$4, weight_kg=$5, activity_level=$6, goal=$7, experience=$8,
       days_per_week=$9, session_minutes=$10, diet=$11, allergies=$12, meals_per_day=$13, budget_inr_per_day=$14, cook_minutes=$15, equipment=$16,
       onboarded_at = CASE WHEN $17::boolean THEN COALESCE(onboarded_at, now()) ELSE onboarded_at END, updated_at=now() WHERE user_id=$1`,
      [userId, p.age, p.sex, p.heightCm, p.weightKg, p.activityLevel, p.goal, p.experience, p.daysPerWeek, p.sessionMinutes, p.diet, p.allergies, p.mealsPerDay, p.budgetInrPerDay, p.cookMinutes, p.equipment, p.onboarded],
    );
  },
};
