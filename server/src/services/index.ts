import type { Db } from "../db";
import { createMailer, type Mailer } from "../mail/mailer";
import { recordsRepo } from "../repositories/records";
import { adminService } from "./admin";
import { authService } from "./auth";
import { entitlementsService } from "./entitlements";
import { exerciseService } from "./exercises";
import { goalService } from "./goals";
import { oauthService } from "./oauth";
import { type GoogleClient, realGoogleClient } from "./google";
import { notifierService } from "./notifier";
import { planService } from "./plan";
import { profileService } from "./profile";
import { relationsService } from "./relations";
import { statsService } from "./stats";
import { workoutService } from "./workouts";

export const makeServices = (pool: Db, mailer: Mailer = createMailer(), google: GoogleClient = realGoogleClient()) => {
  const auth = authService(pool, mailer);
  /** Cross-cutting helpers handed to every feature module. */
  const shared = { mailer, notifier: notifierService(pool), relations: relationsService(pool), entitlements: entitlementsService(pool) };
  return {
    pool, ...shared,
    auth, oauth: oauthService(pool, auth, google), profile: profileService(pool), exercises: exerciseService(pool), workouts: workoutService(pool),
    goals: goalService(pool), stats: statsService(pool), plan: planService(pool), admin: adminService(pool),
    records: (userId: number) => recordsRepo.list(pool, userId),
  };
};
export type Services = ReturnType<typeof makeServices>;
export type Shared = Pick<Services, "mailer" | "notifier" | "relations" | "entitlements">;
