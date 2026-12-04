import type { Queryable } from "../db";

export const goalsRepo = {
  list: async (db: Queryable, userId: number) =>
    (await db.query("SELECT g.id, g.exercise_id, x.name AS exercise, g.target_kg FROM goals g JOIN exercises x ON x.id = g.exercise_id WHERE g.user_id = $1 ORDER BY g.id", [userId])).rows
      .map((r) => ({ id: r.id as number, exerciseId: r.exercise_id as number, exercise: r.exercise as string, targetKg: Number(r.target_kg) })),
  find: async (db: Queryable, userId: number, exerciseId: number) => (await db.query("SELECT id FROM goals WHERE user_id=$1 AND exercise_id=$2", [userId, exerciseId])).rows[0],
  insert: async (db: Queryable, userId: number, exerciseId: number, targetKg: number) => (await db.query("INSERT INTO goals (user_id, exercise_id, target_kg) VALUES ($1,$2,$3) RETURNING id", [userId, exerciseId, targetKg])).rows[0].id as number,
  updateTarget: (db: Queryable, id: number, targetKg: number) => db.query("UPDATE goals SET target_kg = $2 WHERE id = $1", [id, targetKg]),
  remove: async (db: Queryable, id: number, userId: number) => (await db.query("DELETE FROM goals WHERE id=$1 AND user_id=$2", [id, userId])).rowCount ?? 0,
};
