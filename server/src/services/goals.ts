import type { Db } from "../db";
import { badRequest, notFound } from "../errors";
import { exercisesRepo } from "../repositories/exercises";
import { goalsRepo } from "../repositories/goals";
import { workoutsRepo } from "../repositories/workouts";

export const goalService = (pool: Db) => ({
  async list(userId: number) {
    const [goals, bests] = await Promise.all([goalsRepo.list(pool, userId), workoutsRepo.maxWeights(pool, userId)]);
    return goals.map((g) => {
      const bestKg = bests.find((b) => b.exerciseId === g.exerciseId)?.best ?? 0;
      return { ...g, bestKg, progress: Math.min(100, Math.round((bestKg / g.targetKg) * 100)), achieved: bestKg >= g.targetKg };
    });
  },
  /** One goal per exercise: setting it again updates the target. */
  async set(userId: number, exerciseId: number, targetKg: number) {
    if (!(await exercisesRepo.find(pool, exerciseId))) throw badRequest("That exercise does not exist.");
    const existing = await goalsRepo.find(pool, userId, exerciseId);
    if (existing) { await goalsRepo.updateTarget(pool, existing.id, targetKg); return existing.id as number; }
    return goalsRepo.insert(pool, userId, exerciseId, targetKg);
  },
  async remove(userId: number, id: number) { if (!(await goalsRepo.remove(pool, id, userId))) throw notFound("Goal not found."); },
});
