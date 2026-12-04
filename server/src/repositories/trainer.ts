import { ds, type Queryable } from "../db";
import type { PlanInput } from "../validation/trainer";

const inList = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `$${i + from}`).join(",");
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export const trainerRepo = {
  // ---- relationships ----
  findOpenInvite: async (db: Queryable, trainerId: number, email: string) =>
    (await db.query("SELECT id, status FROM trainer_clients WHERE trainer_id = $1 AND invite_email = $2 AND status IN ('PENDING','ACTIVE')", [trainerId, email])).rows[0],
  insertInvite: async (db: Queryable, trainerId: number, email: string, hash: string, days: number) =>
    (await db.query("INSERT INTO trainer_clients (trainer_id, invite_email, invite_token_hash, invite_expires_at) VALUES ($1,$2,$3, now() + ($4 || ' days')::interval) RETURNING id", [trainerId, email, hash, String(days)])).rows[0].id as number,
  rel: async (db: Queryable, trainerId: number, relId: number) =>
    (await db.query("SELECT id, client_id, invite_email, status, invite_token_hash, created_at FROM trainer_clients WHERE id = $1 AND trainer_id = $2", [relId, trainerId])).rows[0],
  relForClient: async (db: Queryable, clientId: number, relId: number) =>
    (await db.query("SELECT id, trainer_id, status FROM trainer_clients WHERE id = $1 AND client_id = $2", [relId, clientId])).rows[0],
  setToken: (db: Queryable, relId: number, hash: string, days: number) =>
    db.query("UPDATE trainer_clients SET invite_token_hash = $2, invite_expires_at = now() + ($3 || ' days')::interval WHERE id = $1 AND status = 'PENDING'", [relId, hash, String(days)]),
  lastInviteAt: async (db: Queryable, relId: number) => (await db.query("SELECT invite_expires_at FROM trainer_clients WHERE id = $1", [relId])).rows[0]?.invite_expires_at as Date | undefined,
  revoke: async (db: Queryable, relId: number) =>
    (await db.query("UPDATE trainer_clients SET status = 'REVOKED', revoked_at = now(), invite_token_hash = NULL WHERE id = $1 AND status IN ('PENDING','ACTIVE')", [relId])).rowCount ?? 0,
  byTokenHash: async (db: Queryable, hash: string) =>
    (await db.query("SELECT r.id, r.trainer_id, r.invite_email, r.status, r.invite_expires_at > now() AS live, u.name AS trainer_name FROM trainer_clients r JOIN users u ON u.id = r.trainer_id WHERE r.invite_token_hash = $1", [hash])).rows[0],
  byId: async (db: Queryable, relId: number) =>
    (await db.query("SELECT r.id, r.trainer_id, r.invite_email, r.status, r.invite_expires_at > now() AS live, u.name AS trainer_name FROM trainer_clients r JOIN users u ON u.id = r.trainer_id WHERE r.id = $1", [relId])).rows[0],
  /** Atomic PENDING → ACTIVE: only one caller can win. */
  accept: async (db: Queryable, relId: number, clientId: number) =>
    (await db.query("UPDATE trainer_clients SET status = 'ACTIVE', client_id = $2, accepted_at = now(), invite_token_hash = NULL WHERE id = $1 AND status = 'PENDING'", [relId, clientId])).rowCount === 1,
  pendingFor: async (db: Queryable, email: string) =>
    (await db.query("SELECT r.id, r.created_at, u.name AS trainer_name FROM trainer_clients r JOIN users u ON u.id = r.trainer_id WHERE r.invite_email = $1 AND r.status = 'PENDING' AND r.invite_expires_at > now() ORDER BY r.id DESC", [email])).rows,
  trainersOf: async (db: Queryable, clientId: number) =>
    (await db.query("SELECT r.id, r.accepted_at, u.id AS trainer_id, u.name FROM trainer_clients r JOIN users u ON u.id = r.trainer_id WHERE r.client_id = $1 AND r.status = 'ACTIVE' ORDER BY r.id", [clientId])).rows,
  trainerListRows: async (db: Queryable, trainerId: number, status: string) =>
    (await db.query(
      `SELECT r.id, r.status, r.client_id, r.invite_email, r.created_at, r.accepted_at, u.name, u.email, p.goal, p.days_per_week, p.age, p.sex, p.height_cm, p.weight_kg, p.activity_level
       FROM trainer_clients r LEFT JOIN users u ON u.id = r.client_id LEFT JOIN profiles p ON p.user_id = r.client_id
       WHERE r.trainer_id = $1 ${status === "all" ? "" : "AND r.status = $2"} ORDER BY r.id DESC`, status === "all" ? [trainerId] : [trainerId, status])).rows,

  // ---- activity aggregates (scoped by explicit client ids; callers have already authorised them) ----
  workoutActivity: async (db: Queryable, ids: number[], since: string) => {
    if (!ids.length) return [];
    return (await db.query(`SELECT user_id, MAX(performed_on) AS last_on, SUM(CASE WHEN performed_on >= $1 THEN 1 ELSE 0 END) AS recent FROM workouts WHERE user_id IN (${inList(ids.length, 2)}) GROUP BY user_id`, [since, ...ids])).rows
      .map((r) => ({ userId: r.user_id as number, lastOn: ds(r.last_on), recent: Number(r.recent) }));
  },
  foodDays: async (db: Queryable, ids: number[], since: string) => {
    if (!ids.length) return [];
    return (await db.query(`SELECT user_id, logged_on, SUM(calories) AS cal, SUM(protein_g) AS protein FROM food_logs WHERE user_id IN (${inList(ids.length, 2)}) AND logged_on >= $1 GROUP BY user_id, logged_on ORDER BY logged_on`, [since, ...ids])).rows
      .map((r) => ({ userId: r.user_id as number, date: ds(r.logged_on), calories: Number(r.cal), proteinG: Number(r.protein) }));
  },
  lastFoodLog: async (db: Queryable, ids: number[]) => {
    if (!ids.length) return [];
    return (await db.query(`SELECT user_id, MAX(logged_on) AS last_on FROM food_logs WHERE user_id IN (${inList(ids.length)}) GROUP BY user_id`, ids)).rows.map((r) => ({ userId: r.user_id as number, lastOn: ds(r.last_on) }));
  },
  recentWorkouts: async (db: Queryable, ids: number[], limit: number) => {
    if (!ids.length) return [];
    return (await db.query(`SELECT w.id, w.user_id, w.title, w.performed_on, u.name FROM workouts w JOIN users u ON u.id = w.user_id WHERE w.user_id IN (${inList(ids.length)}) ORDER BY w.performed_on DESC, w.id DESC LIMIT ${Number(limit)}`, ids)).rows
      .map((r) => ({ id: r.id as number, clientId: r.user_id as number, client: r.name as string, title: r.title as string, date: ds(r.performed_on) }));
  },
  upcomingSessions: async (db: Queryable, trainerId: number, limit: number) =>
    (await db.query(`SELECT s.id, s.title, s.starts_at, s.duration_min, u.name AS client FROM trainer_sessions s JOIN users u ON u.id = s.client_id WHERE s.trainer_id = $1 AND s.status = 'SCHEDULED' AND s.starts_at > now() ORDER BY s.starts_at LIMIT ${Number(limit)}`, [trainerId])).rows
      .map((r) => ({ id: r.id as number, title: r.title as string, startsAt: iso(r.starts_at), durationMin: r.duration_min as number, client: r.client as string })),
  foodByDay: async (db: Queryable, userId: number, since: string) =>
    (await db.query("SELECT logged_on, SUM(calories) AS cal, SUM(protein_g) AS protein, SUM(carbs_g) AS carbs, SUM(fat_g) AS fat FROM food_logs WHERE user_id = $1 AND logged_on >= $2 GROUP BY logged_on ORDER BY logged_on", [userId, since])).rows
      .map((r) => ({ date: ds(r.logged_on), calories: Number(r.cal), proteinG: Number(r.protein), carbsG: Number(r.carbs), fatG: Number(r.fat) })),
  weights: async (db: Queryable, userId: number) =>
    (await db.query("SELECT logged_on, weight_kg FROM progress_logs WHERE user_id = $1 ORDER BY logged_on DESC LIMIT 120", [userId])).rows.reverse().map((r) => ({ date: ds(r.logged_on), weightKg: Number(r.weight_kg) })),
  clientProfile: async (db: Queryable, clientId: number) =>
    (await db.query("SELECT u.name, u.email, p.* FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1", [clientId])).rows[0],

  // ---- notes ----
  notes: async (db: Queryable, trainerId: number, clientId: number) =>
    (await db.query("SELECT id, body, created_at FROM client_notes WHERE trainer_id = $1 AND client_id = $2 ORDER BY id DESC LIMIT 100", [trainerId, clientId])).rows.map((r) => ({ id: r.id as number, body: r.body as string, createdAt: iso(r.created_at) })),
  addNote: async (db: Queryable, trainerId: number, clientId: number, body: string) => {
    const r = (await db.query("INSERT INTO client_notes (trainer_id, client_id, body) VALUES ($1,$2,$3) RETURNING id, created_at", [trainerId, clientId, body])).rows[0];
    return { id: r.id as number, body, createdAt: iso(r.created_at) };
  },
  deleteNote: async (db: Queryable, trainerId: number, clientId: number, noteId: number) =>
    (await db.query("DELETE FROM client_notes WHERE id = $1 AND trainer_id = $2 AND client_id = $3", [noteId, trainerId, clientId])).rowCount ?? 0,

  // ---- plans ----
  insertPlan: async (db: Queryable, trainerId: number, clientId: number | null, sourceId: number | null, p: PlanInput): Promise<number> => {
    const id = (await db.query("INSERT INTO workout_plans (trainer_id, client_id, source_plan_id, name, description) VALUES ($1,$2,$3,$4,$5) RETURNING id", [trainerId, clientId, sourceId, p.name, p.description])).rows[0].id as number;
    await trainerRepo.insertDays(db, id, p);
    return id;
  },
  insertDays: async (db: Queryable, planId: number, p: PlanInput) => {
    for (const [di, d] of p.days.entries()) {
      const dayId = (await db.query("INSERT INTO workout_plan_days (plan_id, position, name) VALUES ($1,$2,$3) RETURNING id", [planId, di, d.name])).rows[0].id;
      for (const [ei, e] of d.exercises.entries())
        await db.query("INSERT INTO workout_plan_exercises (day_id, exercise_id, position, sets, reps, weight_kg, rest_sec, instructions) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [dayId, e.exerciseId, ei, e.sets, e.reps, e.weightKg, e.restSec, e.instructions]);
    }
  },
  replaceDays: async (db: Queryable, planId: number, p: PlanInput) => {
    await db.query("UPDATE workout_plans SET name = $2, description = $3, updated_at = now() WHERE id = $1", [planId, p.name, p.description]);
    await db.query("DELETE FROM workout_plan_days WHERE plan_id = $1", [planId]);
    await trainerRepo.insertDays(db, planId, p);
  },
  archivePlan: async (db: Queryable, planId: number) => (await db.query("UPDATE workout_plans SET status = 'ARCHIVED', updated_at = now() WHERE id = $1", [planId])).rowCount ?? 0,
  /** Plan headers visible to the trainer (templates when clientId === null, otherwise plans assigned to that client). */
  plansOfTrainer: async (db: Queryable, trainerId: number, clientId: number | null | "any") => {
    const cond = clientId === "any" ? "client_id IS NULL" : clientId === null ? "client_id IS NULL" : "client_id = $2";
    return (await db.query(`SELECT id, client_id, name, description, status, created_at FROM workout_plans WHERE trainer_id = $1 AND status = 'ACTIVE' AND ${cond} ORDER BY id DESC`, typeof clientId === "number" ? [trainerId, clientId] : [trainerId])).rows;
  },
  plansOfClient: async (db: Queryable, clientId: number) =>
    (await db.query("SELECT p.id, p.client_id, p.trainer_id, p.name, p.description, p.status, p.created_at, u.name AS trainer FROM workout_plans p JOIN users u ON u.id = p.trainer_id WHERE p.client_id = $1 AND p.status = 'ACTIVE' ORDER BY p.id DESC", [clientId])).rows,
  planHeader: async (db: Queryable, planId: number) => (await db.query("SELECT id, trainer_id, client_id, name, description, status FROM workout_plans WHERE id = $1", [planId])).rows[0],
  planBody: async (db: Queryable, planIds: number[]) => {
    if (!planIds.length) return new Map<number, any[]>();
    const days = (await db.query(`SELECT id, plan_id, position, name FROM workout_plan_days WHERE plan_id IN (${inList(planIds.length)}) ORDER BY plan_id, position`, planIds)).rows;
    const dayIds = days.map((d) => d.id as number);
    const ex = dayIds.length ? (await db.query(
      `SELECT e.id, e.day_id, e.exercise_id, x.name, x.muscle_group, e.sets, e.reps, e.weight_kg, e.rest_sec, e.instructions FROM workout_plan_exercises e JOIN exercises x ON x.id = e.exercise_id WHERE e.day_id IN (${inList(dayIds.length)}) ORDER BY e.day_id, e.position`, dayIds)).rows : [];
    const out = new Map<number, any[]>();
    for (const d of days) {
      const list = out.get(d.plan_id) ?? [];
      list.push({ id: d.id, name: d.name, exercises: ex.filter((e) => e.day_id === d.id).map((e) => ({ exerciseId: e.exercise_id, name: e.name, muscleGroup: e.muscle_group, sets: e.sets, reps: e.reps, weightKg: e.weight_kg == null ? null : Number(e.weight_kg), restSec: e.rest_sec, instructions: e.instructions })) });
      out.set(d.plan_id, list);
    }
    return out;
  },
  /** For the completion badges: every logged workout that fulfilled one of these plan days. */
  completions: async (db: Queryable, dayIds: number[]) => {
    if (!dayIds.length) return [];
    return (await db.query(`SELECT plan_day_id, performed_on FROM workouts WHERE plan_day_id IN (${inList(dayIds.length)}) ORDER BY performed_on`, dayIds)).rows.map((r) => ({ dayId: r.plan_day_id as number, date: ds(r.performed_on) }));
  },
  dayForClient: async (db: Queryable, dayId: number, clientId: number) =>
    (await db.query("SELECT d.id, d.name, d.plan_id, p.name AS plan_name FROM workout_plan_days d JOIN workout_plans p ON p.id = d.plan_id WHERE d.id = $1 AND p.client_id = $2 AND p.status = 'ACTIVE'", [dayId, clientId])).rows[0],
  exerciseCount: async (db: Queryable, ids: number[]) => ids.length ? Number((await db.query(`SELECT COUNT(*) AS n FROM exercises WHERE id IN (${inList(ids.length)})`, ids)).rows[0].n) : 0,
};
