import type { Db } from "../db";
import { computeMetrics } from "../domain/health";
import { notFound } from "../errors";
import { profilesRepo, type ProfileRow } from "../repositories/profiles";

export const profileService = (pool: Db) => {
  const get = async (userId: number) => {
    const profile = await profilesRepo.get(pool, userId);
    if (!profile) throw notFound("Profile not found.");
    return { profile, metrics: computeMetrics(profile) };
  };
  return {
    get,
    async update(userId: number, patch: Partial<ProfileRow>) {
      const { profile } = await get(userId);
      const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      await profilesRepo.update(pool, userId, { ...profile, ...clean });
      return get(userId);
    },
  };
};
