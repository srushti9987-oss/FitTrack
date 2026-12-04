import type { Db } from "../db";
import { AppError } from "../errors";

export type PlanId = "free" | "trainer" | "pro";
export interface Entitlements { plan: PlanId; maxActiveClients: number; aiMessagesPerDay: number; advancedAnalytics: boolean; }

/** Plan limits live in one place so pricing can change without touching feature code. No payment provider is integrated yet. */
export const PLAN_LIMITS: Record<PlanId, Omit<Entitlements, "plan">> = {
  free: { maxActiveClients: 0, aiMessagesPerDay: 10, advancedAnalytics: false },
  trainer: { maxActiveClients: 15, aiMessagesPerDay: 30, advancedAnalytics: false },
  pro: { maxActiveClients: 100, aiMessagesPerDay: 200, advancedAnalytics: true },
};

export const entitlementsService = (pool: Db) => {
  /** An active/trialing subscription wins; otherwise trainers default to the Trainer plan and everyone else to Free. */
  async function forUser(userId: number): Promise<Entitlements> {
    const sub = (await pool.query("SELECT plan FROM subscriptions WHERE user_id = $1 AND status IN ('active','trialing') ORDER BY id DESC LIMIT 1", [userId])).rows[0];
    const role = (await pool.query("SELECT role FROM users WHERE id = $1", [userId])).rows[0]?.role;
    const plan: PlanId = sub?.plan ?? (role === "trainer" || role === "admin" ? "trainer" : "free");
    return { plan, ...PLAN_LIMITS[plan] };
  }
  return {
    forUser,
    async assertClientSlot(trainerId: number) {
      const e = await forUser(trainerId);
      const used = Number((await pool.query("SELECT COUNT(*) AS n FROM trainer_clients WHERE trainer_id = $1 AND status IN ('ACTIVE','PENDING')", [trainerId])).rows[0].n);
      if (used >= e.maxActiveClients) throw new AppError(402, `Your ${e.plan} plan allows ${e.maxActiveClients} clients. Upgrade to add more.`, "plan_limit");
    },
  };
};
export type EntitlementsService = ReturnType<typeof entitlementsService>;
