import type { Queryable } from "../db";

export interface ExerciseIn { name: string; muscleGroup: string; equipment: string; difficulty: string; isCompound: boolean; }
const map = (r: any) => ({ id: r.id, name: r.name, muscleGroup: r.muscle_group, equipment: r.equipment, difficulty: r.difficulty, isCompound: r.is_compound });
export const exercisesRepo = {
  all: async (db: Queryable) => (await db.query("SELECT * FROM exercises ORDER BY id")).rows.map(map),
  find: async (db: Queryable, id: number) => { const r = (await db.query("SELECT * FROM exercises WHERE id = $1", [id])).rows[0]; return r && map(r); },
  findMany: async (db: Queryable, ids: number[]) =>
    ids.length ? (await db.query(`SELECT * FROM exercises WHERE id IN (${ids.map((_, i) => `$${i + 1}`).join(",")})`, ids)).rows.map(map) : [],
  count: async (db: Queryable) => Number((await db.query("SELECT COUNT(*) AS n FROM exercises")).rows[0].n),
  search: async (db: Queryable, f: { q?: string; muscleGroup?: string; difficulty?: string; equipment?: string; limit: number; offset: number }) => {
    const where: string[] = []; const params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace("?", `$${params.length}`)); };
    if (f.q) add("name ILIKE ?", `%${f.q}%`);
    if (f.muscleGroup) add("muscle_group = ?", f.muscleGroup);
    if (f.difficulty) add("difficulty = ?", f.difficulty);
    if (f.equipment) add("equipment = ?", f.equipment);
    const w = where.length ? " WHERE " + where.join(" AND ") : "";
    const total = Number((await db.query(`SELECT COUNT(*) AS n FROM exercises${w}`, params)).rows[0].n);
    const rows = (await db.query(`SELECT * FROM exercises${w} ORDER BY name LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, f.limit, f.offset])).rows.map(map);
    return { rows, total };
  },
  insert: async (db: Queryable, e: ExerciseIn) =>
    map((await db.query("INSERT INTO exercises (name, muscle_group, equipment, difficulty, is_compound) VALUES ($1,$2,$3,$4,$5) RETURNING *", [e.name, e.muscleGroup, e.equipment, e.difficulty, e.isCompound])).rows[0]),
  update: async (db: Queryable, id: number, e: ExerciseIn) => {
    const r = (await db.query("UPDATE exercises SET name=$2, muscle_group=$3, equipment=$4, difficulty=$5, is_compound=$6 WHERE id=$1 RETURNING *", [id, e.name, e.muscleGroup, e.equipment, e.difficulty, e.isCompound])).rows[0];
    return r && map(r);
  },
  remove: async (db: Queryable, id: number) => (await db.query("DELETE FROM exercises WHERE id = $1", [id])).rowCount ?? 0,
  usageCount: async (db: Queryable, id: number) => Number((await db.query("SELECT COUNT(*) AS n FROM workout_entries WHERE exercise_id = $1", [id])).rows[0].n),
};
