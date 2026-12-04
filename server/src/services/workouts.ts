import { type Db, type Queryable, withTx } from "../db";
import { bestRecord } from "../domain/records";
import { badRequest, notFound } from "../errors";
import { exercisesRepo } from "../repositories/exercises";
import { recordsRepo } from "../repositories/records";
import { type EntryIn, type WorkoutIn, workoutsRepo } from "../repositories/workouts";

export interface WorkoutInput extends WorkoutIn { entries: EntryIn[]; }

/** Personal records are derived data: rebuilt from the logged sets whenever workouts change. */
async function rebuildRecords(db: Queryable, userId: number, exerciseIds: number[]) {
  const sets = await workoutsRepo.setsFor(db, userId, exerciseIds);
  for (const id of exerciseIds) {
    const best = bestRecord(sets.filter((s) => s.exerciseId === id));
    if (best) await recordsRepo.upsert(db, userId, id, best); else await recordsRepo.remove(db, userId, id);
  }
}

export const workoutService = (pool: Db) => {
  const detail = async (db: Queryable, id: number, userId: number) => {
    const w = await workoutsRepo.find(db, id, userId);
    if (!w) throw notFound("Workout not found.");
    return { ...w, entries: await workoutsRepo.entriesFor(db, [id]) };
  };
  const assertExercises = async (db: Queryable, entries: EntryIn[]) => {
    const ids = [...new Set(entries.map((e) => e.exerciseId))];
    if ((await exercisesRepo.findMany(db, ids)).length !== ids.length) throw badRequest("One or more exercises do not exist.");
    return ids;
  };

  const assertPlanDay = async (db: Queryable, userId: number, dayId?: number | null) => {
    if (dayId && !(await workoutsRepo.planDayBelongsTo(db, dayId, userId))) throw badRequest("That plan day is not assigned to you.");
  };

  return {
    get: (userId: number, id: number) => detail(pool, id, userId),

    async list(userId: number, f: { q?: string; exerciseId?: number; from?: string; to?: string; page: number; limit: number }) {
      const { rows, total } = await workoutsRepo.list(pool, userId, { ...f, offset: (f.page - 1) * f.limit });
      const entries = await workoutsRepo.entriesFor(pool, rows.map((r) => r.id));
      const items = rows.map((w) => ({ ...w, entries: entries.filter((e) => e.workoutId === w.id) }));
      return { items, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) };
    },

    /** One transaction: workout + entries + record rebuild. If any step fails, nothing is saved. */
    create: (userId: number, input: WorkoutInput) => withTx(pool, async (db) => {
      const ids = await assertExercises(db, input.entries);
      await assertPlanDay(db, userId, input.planDayId);
      const before = await recordsRepo.list(db, userId, ids);
      const id = await workoutsRepo.insert(db, userId, input);
      await workoutsRepo.insertEntries(db, id, input.entries);
      await rebuildRecords(db, userId, ids);
      const after = await recordsRepo.list(db, userId, ids);
      const newRecords = after.filter((a) => { const b = before.find((x) => x.exerciseId === a.exerciseId); return !b || a.estimated1rm > b.estimated1rm; });
      return { workout: await detail(db, id, userId), newRecords };
    }),

    update: (userId: number, id: number, input: WorkoutInput) => withTx(pool, async (db) => {
      const old = await detail(db, id, userId);
      const ids = await assertExercises(db, input.entries);
      await assertPlanDay(db, userId, input.planDayId);
      await workoutsRepo.update(db, id, userId, input);
      await workoutsRepo.deleteEntries(db, id);
      await workoutsRepo.insertEntries(db, id, input.entries);
      await rebuildRecords(db, userId, [...new Set([...ids, ...old.entries.map((e: { exerciseId: number }) => e.exerciseId)])]);
      return detail(db, id, userId);
    }),

    remove: (userId: number, id: number) => withTx(pool, async (db) => {
      await detail(db, id, userId);
      const ids = await workoutsRepo.exerciseIdsOf(db, id);
      await workoutsRepo.remove(db, id, userId);
      await rebuildRecords(db, userId, ids);
    }),
  };
};
