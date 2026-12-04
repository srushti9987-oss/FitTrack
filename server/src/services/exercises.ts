import type { Db } from "../db";
import { conflict, notFound } from "../errors";
import { exercisesRepo, type ExerciseIn } from "../repositories/exercises";

const isUnique = (e: any) => e?.code === "23505" || /unique|duplicate/i.test(String(e?.message));
export const exerciseService = (pool: Db) => ({
  async list(f: { q?: string; muscleGroup?: string; difficulty?: string; equipment?: string; page: number; limit: number }) {
    const { rows, total } = await exercisesRepo.search(pool, { ...f, offset: (f.page - 1) * f.limit });
    return { items: rows, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) };
  },
  async get(id: number) { const e = await exercisesRepo.find(pool, id); if (!e) throw notFound("Exercise not found."); return e; },
  async create(e: ExerciseIn) { try { return await exercisesRepo.insert(pool, e); } catch (err) { if (isUnique(err)) throw conflict("An exercise with this name already exists."); throw err; } },
  async update(id: number, e: ExerciseIn) {
    try { const r = await exercisesRepo.update(pool, id, e); if (!r) throw notFound("Exercise not found."); return r; }
    catch (err) { if (isUnique(err)) throw conflict("An exercise with this name already exists."); throw err; }
  },
  async remove(id: number) {
    if (await exercisesRepo.usageCount(pool, id)) throw conflict("This exercise is used in logged workouts and cannot be deleted.");
    if (!(await exercisesRepo.remove(pool, id))) throw notFound("Exercise not found.");
  },
});
