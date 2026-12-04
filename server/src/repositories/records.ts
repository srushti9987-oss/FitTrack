import { ds, type Queryable } from "../db";
import type { Record1RM } from "../domain/records";

export const recordsRepo = {
  list: async (db: Queryable, userId: number, exerciseIds?: number[]) => {
    const rows = (await db.query(
      "SELECT r.exercise_id, x.name AS exercise, x.muscle_group, r.weight_kg, r.reps, r.estimated_1rm, r.achieved_on FROM personal_records r JOIN exercises x ON x.id = r.exercise_id WHERE r.user_id = $1 ORDER BY r.estimated_1rm DESC", [userId])).rows
      .map((r) => ({ exerciseId: r.exercise_id as number, exercise: r.exercise as string, muscleGroup: r.muscle_group as string, weightKg: Number(r.weight_kg), reps: r.reps as number, estimated1rm: Number(r.estimated_1rm), achievedOn: ds(r.achieved_on) }));
    return exerciseIds ? rows.filter((r) => exerciseIds.includes(r.exerciseId)) : rows;
  },
  upsert: async (db: Queryable, userId: number, exerciseId: number, r: Record1RM) => {
    const existing = (await db.query("SELECT id FROM personal_records WHERE user_id=$1 AND exercise_id=$2", [userId, exerciseId])).rows[0];
    if (existing) await db.query("UPDATE personal_records SET weight_kg=$2, reps=$3, estimated_1rm=$4, achieved_on=$5 WHERE id=$1", [existing.id, r.weightKg, r.reps, r.estimated1rm, r.achievedOn]);
    else await db.query("INSERT INTO personal_records (user_id, exercise_id, weight_kg, reps, estimated_1rm, achieved_on) VALUES ($1,$2,$3,$4,$5,$6)", [userId, exerciseId, r.weightKg, r.reps, r.estimated1rm, r.achievedOn]);
  },
  remove: (db: Queryable, userId: number, exerciseId: number) => db.query("DELETE FROM personal_records WHERE user_id=$1 AND exercise_id=$2", [userId, exerciseId]),
};
