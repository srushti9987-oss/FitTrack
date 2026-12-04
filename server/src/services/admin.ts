import type { Db } from "../db";
import { badRequest, notFound } from "../errors";
import { exercisesRepo } from "../repositories/exercises";
import { usersRepo } from "../repositories/users";
import { workoutsRepo } from "../repositories/workouts";
import type { Role } from "../types";
import { addDays } from "./stats";

export const adminService = (pool: Db) => ({
  async overview() {
    const since = addDays(new Date().toISOString().slice(0, 10), -7);
    const [users, exercises, counts] = await Promise.all([usersRepo.count(pool), exercisesRepo.count(pool), workoutsRepo.platformCounts(pool, since)]);
    return { users, exercises, workouts: counts.workouts, newUsersLast7Days: counts.newUsers };
  },
  async users(page: number, limit: number) {
    const total = await usersRepo.count(pool);
    const rows = await usersRepo.list(pool, limit, (page - 1) * limit);
    return { items: rows.map((u) => ({ ...u, created_at: undefined, createdAt: u.created_at instanceof Date ? u.created_at.toISOString() : String(u.created_at) })), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
  },
  async setRole(actorId: number, id: number, role: Role) {
    if (actorId === id) throw badRequest("You cannot change your own role.");
    if (!(await usersRepo.setRole(pool, id, role))) throw notFound("User not found.");
  },
});
