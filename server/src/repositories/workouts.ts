import { ds, type Queryable } from "../db";

export interface WorkoutIn { date: string; title: string; durationMin: number | null; notes: string; planDayId?: number | null; }
export interface EntryIn { exerciseId: number; sets: number; reps: number; weightKg: number; }
const mapWorkout = (r: any) => ({ id: r.id, date: ds(r.performed_on), title: r.title, durationMin: r.duration_min, notes: r.notes, planDayId: (r.plan_day_id ?? null) as number | null });

export const workoutsRepo = {
  /** A plan day may only be linked by the client the plan was assigned to. */
  planDayBelongsTo: async (db: Queryable, dayId: number, userId: number) =>
    ((await db.query("SELECT 1 FROM workout_plan_days d JOIN workout_plans p ON p.id = d.plan_id WHERE d.id = $1 AND p.client_id = $2", [dayId, userId])).rowCount ?? 0) > 0,
  insert: async (db: Queryable, userId: number, w: WorkoutIn): Promise<number> =>
    (await db.query("INSERT INTO workouts (user_id, performed_on, title, duration_min, notes, plan_day_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", [userId, w.date, w.title, w.durationMin, w.notes, w.planDayId ?? null])).rows[0].id,
  update: async (db: Queryable, id: number, userId: number, w: WorkoutIn) =>
    (await db.query("UPDATE workouts SET performed_on=$3, title=$4, duration_min=$5, notes=$6, plan_day_id=$7 WHERE id=$1 AND user_id=$2", [id, userId, w.date, w.title, w.durationMin, w.notes, w.planDayId ?? null])).rowCount ?? 0,
  remove: async (db: Queryable, id: number, userId: number) => (await db.query("DELETE FROM workouts WHERE id=$1 AND user_id=$2", [id, userId])).rowCount ?? 0,
  find: async (db: Queryable, id: number, userId: number) => { const r = (await db.query("SELECT * FROM workouts WHERE id=$1 AND user_id=$2", [id, userId])).rows[0]; return r && mapWorkout(r); },
  insertEntries: async (db: Queryable, workoutId: number, entries: EntryIn[]) => {
    for (const [i, e] of entries.entries())
      await db.query("INSERT INTO workout_entries (workout_id, exercise_id, sets, reps, weight_kg, position) VALUES ($1,$2,$3,$4,$5,$6)", [workoutId, e.exerciseId, e.sets, e.reps, e.weightKg, i]);
  },
  deleteEntries: (db: Queryable, workoutId: number) => db.query("DELETE FROM workout_entries WHERE workout_id = $1", [workoutId]),
  exerciseIdsOf: async (db: Queryable, workoutId: number) => (await db.query("SELECT DISTINCT exercise_id FROM workout_entries WHERE workout_id = $1", [workoutId])).rows.map((r) => r.exercise_id as number),

  list: async (db: Queryable, userId: number, f: { q?: string; exerciseId?: number; from?: string; to?: string; limit: number; offset: number }) => {
    const params: unknown[] = [userId]; const where = ["user_id = $1"];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replaceAll("?", `$${params.length}`)); };
    if (f.q) add("(title ILIKE ? OR notes ILIKE ?)", `%${f.q}%`);
    if (f.exerciseId) add("id IN (SELECT workout_id FROM workout_entries WHERE exercise_id = ?)", f.exerciseId);
    if (f.from) add("performed_on >= ?", f.from);
    if (f.to) add("performed_on <= ?", f.to);
    const w = where.join(" AND ");
    const total = Number((await db.query(`SELECT COUNT(*) AS n FROM workouts WHERE ${w}`, params)).rows[0].n);
    const rows = (await db.query(`SELECT * FROM workouts WHERE ${w} ORDER BY performed_on DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, f.limit, f.offset])).rows.map(mapWorkout);
    return { rows, total };
  },
  entriesFor: async (db: Queryable, workoutIds: number[]) => {
    if (!workoutIds.length) return [];
    const ph = workoutIds.map((_, i) => `$${i + 1}`).join(",");
    return (await db.query(
      `SELECT e.id, e.workout_id, e.exercise_id, x.name AS exercise, x.muscle_group, e.sets, e.reps, e.weight_kg
       FROM workout_entries e JOIN exercises x ON x.id = e.exercise_id WHERE e.workout_id IN (${ph}) ORDER BY e.position, e.id`, workoutIds)).rows
      .map((r) => ({ id: r.id, workoutId: r.workout_id, exerciseId: r.exercise_id, exercise: r.exercise, muscleGroup: r.muscle_group, sets: r.sets, reps: r.reps, weightKg: Number(r.weight_kg) }));
  },
  /** Every set a user logged for the given exercises (used to derive personal records). */
  setsFor: async (db: Queryable, userId: number, exerciseIds: number[]) => {
    if (!exerciseIds.length) return [];
    const ph = exerciseIds.map((_, i) => `$${i + 2}`).join(",");
    return (await db.query(
      `SELECT e.exercise_id, e.workout_id, w.performed_on, e.reps, e.weight_kg
       FROM workout_entries e JOIN workouts w ON w.id = e.workout_id WHERE w.user_id = $1 AND e.exercise_id IN (${ph})`, [userId, ...exerciseIds])).rows
      .map((r) => ({ exerciseId: r.exercise_id as number, workoutId: r.workout_id as number, date: ds(r.performed_on), reps: r.reps as number, weightKg: Number(r.weight_kg) }));
  },
  /** Entries (with date + muscle) since a date; feeds stats and the recommendation engine. */
  entriesSince: async (db: Queryable, userId: number, since: string) =>
    (await db.query(
      `SELECT e.exercise_id, x.muscle_group, w.performed_on, e.sets, e.reps, e.weight_kg
       FROM workout_entries e JOIN workouts w ON w.id = e.workout_id JOIN exercises x ON x.id = e.exercise_id
       WHERE w.user_id = $1 AND w.performed_on >= $2`, [userId, since])).rows
      .map((r) => ({ exerciseId: r.exercise_id as number, muscleGroup: r.muscle_group as string, date: ds(r.performed_on), sets: r.sets as number, reps: r.reps as number, weightKg: Number(r.weight_kg) })),
  /** All of one user's entries for one exercise (every date), for history and PR timelines. */
  entriesForExercise: async (db: Queryable, userId: number, exerciseId: number) =>
    (await db.query("SELECT e.exercise_id, w.performed_on, e.sets, e.reps, e.weight_kg FROM workout_entries e JOIN workouts w ON w.id = e.workout_id WHERE w.user_id = $1 AND e.exercise_id = $2", [userId, exerciseId])).rows
      .map((r) => ({ exerciseId: r.exercise_id as number, date: ds(r.performed_on), sets: r.sets as number, reps: r.reps as number, weightKg: Number(r.weight_kg) })),
  datesAll: async (db: Queryable, userId: number) => (await db.query("SELECT DISTINCT performed_on FROM workouts WHERE user_id = $1", [userId])).rows.map((r) => ds(r.performed_on)),
  countSince: async (db: Queryable, userId: number, since: string) => Number((await db.query("SELECT COUNT(*) AS n FROM workouts WHERE user_id = $1 AND performed_on >= $2", [userId, since])).rows[0].n),
  totals: async (db: Queryable, userId: number) => {
    const r = (await db.query("SELECT COUNT(*) AS n, AVG(duration_min) AS avg_min FROM workouts WHERE user_id = $1", [userId])).rows[0];
    return { count: Number(r.n), avgMinutes: r.avg_min == null ? null : Math.round(Number(r.avg_min)) };
  },
  totalVolume: async (db: Queryable, userId: number) =>
    Number((await db.query("SELECT COALESCE(SUM(e.sets * e.reps * e.weight_kg), 0) AS v FROM workout_entries e JOIN workouts w ON w.id = e.workout_id WHERE w.user_id = $1", [userId])).rows[0].v),
  maxWeights: async (db: Queryable, userId: number) =>
    (await db.query("SELECT e.exercise_id, MAX(e.weight_kg) AS best FROM workout_entries e JOIN workouts w ON w.id = e.workout_id WHERE w.user_id = $1 GROUP BY e.exercise_id", [userId])).rows
      .map((r) => ({ exerciseId: r.exercise_id as number, best: Number(r.best) })),
  progress: async (db: Queryable, userId: number, exerciseId: number) =>
    (await db.query("SELECT w.performed_on, e.reps, e.weight_kg FROM workout_entries e JOIN workouts w ON w.id = e.workout_id WHERE w.user_id = $1 AND e.exercise_id = $2 ORDER BY w.performed_on", [userId, exerciseId])).rows
      .map((r) => ({ date: ds(r.performed_on), reps: r.reps as number, weightKg: Number(r.weight_kg) })),
  platformCounts: async (db: Queryable, since: string) => ({
    workouts: Number((await db.query("SELECT COUNT(*) AS n FROM workouts")).rows[0].n),
    newUsers: Number((await db.query("SELECT COUNT(*) AS n FROM users WHERE created_at >= $1", [since])).rows[0].n),
  }),
};
