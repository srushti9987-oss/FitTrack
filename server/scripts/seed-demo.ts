/**
 * Demo data for screenshots and local demos. NOT for production.
 *
 *   DATABASE_URL=postgres://...local... npm run seed:demo
 *
 * Creates (idempotent) one trainer, one client, ~6 weeks of workouts with realistic progression, goals,
 * one trainer plan assigned to the client, and one trainer note. Everything goes through the service layer.
 * Refuses to run when NODE_ENV=production, and refuses remote hosted databases unless SEED_ALLOW_REMOTE=yes.
 */
import "dotenv/config";
import { createPool, migrate } from "../src/db";
import { DevMailer } from "../src/mail/mailer";
import { seedExercises } from "../src/seed";
import { makeServices } from "../src/services";
import { trainerService } from "../src/services/trainer";
import { usersRepo } from "../src/repositories/users";
import { exercisesRepo } from "../src/repositories/exercises";

export const DEMO_PASSWORD = "Demo-Pass-2026";
export const DEMO_TRAINER = "demo.trainer@fittrack.local";
export const DEMO_CLIENT = "demo.client@fittrack.local";

const ctx = { ip: "127.0.0.1", userAgent: "seed-demo" };
const day = (daysAgo: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - daysAgo); return d.toISOString().slice(0, 10); };

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data with NODE_ENV=production.");
  if (!process.env.JWT_SECRET) throw new Error("Set JWT_SECRET (same as your local server .env); the service layer needs it.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL to a LOCAL/throwaway database.");
  const host = new URL(url).hostname;
  if (!/^(localhost|127\.0\.0\.1|db|postgres)$/.test(host) && process.env.SEED_ALLOW_REMOTE !== "yes")
    throw new Error(`Refusing to seed remote database host "${host}". This is demo data; use a local database.`);

  const pool = createPool(url);
  await migrate(pool);
  await seedExercises(pool);
  const mailer = new DevMailer();
  const svc = makeServices(pool, mailer);
  const trainerSvc = trainerService(pool, svc);

  if ((await usersRepo.findByEmail(pool, DEMO_TRAINER)) || (await usersRepo.findByEmail(pool, DEMO_CLIENT))) { console.log("Demo users already exist; nothing to do."); return; }

  const verify = async (email: string) => {
    const token = mailer.last(email)?.text.match(/token=([A-Za-z0-9_-]+)/)?.[1];
    if (!token) throw new Error("no verification mail for " + email);
    await svc.auth.verifyEmail(token);
  };
  const t = await svc.auth.register("Demo Trainer", DEMO_TRAINER, DEMO_PASSWORD, ctx, "trainer"); await verify(DEMO_TRAINER);
  const c = await svc.auth.register("Demo Client", DEMO_CLIENT, DEMO_PASSWORD, ctx); await verify(DEMO_CLIENT);

  const ex = new Map((await exercisesRepo.all(pool)).map((e: any) => [e.name as string, e.id as number]));
  const id = (n: string) => { const v = ex.get(n); if (!v) throw new Error("missing exercise " + n); return v; };

  await svc.profile.update(c.user.id, { age: 24, sex: "female", heightCm: 165, weightKg: 62, goal: "build_muscle", experience: "beginner", daysPerWeek: 3, sessionMinutes: 60, equipment: "full_gym", onboarded: true });

  // Six weeks, three sessions a week, small realistic increases. daysAgo counts back from today.
  const sessions: [number, string, [string, number, number, number][]][] = [];
  for (let w = 0; w < 6; w++) {
    const base = 41 - w * 7; // oldest first
    sessions.push([base, "Push day", [["Bench Press", 3, 8, 40 + w * 2.5], ["Overhead Press", 3, 8, 25 + w * 2.5], ["Triceps Pushdown", 3, 12, 15 + w * 2.5]]]);
    sessions.push([base - 2, "Pull day", [["Lat Pulldown", 3, 10, 35 + w * 2.5], ["Seated Cable Row", 3, 10, 35 + w * 2.5], ["Hammer Curl", 3, 12, 8 + (w % 3) * 2]]]);
    sessions.push([base - 4, "Leg day", [["Barbell Squat", 3, 8, 50 + w * 5], ["Romanian Deadlift", 3, 8, 50 + w * 5], ["Leg Curl", 3, 12, 25 + w * 2.5]]]);
  }
  for (const [ago, title, entries] of sessions) {
    if (ago < 1) continue;
    await svc.workouts.create(c.user.id, { date: day(ago), title, durationMin: 55, notes: "", entries: entries.map(([n, sets, reps, weightKg]) => ({ exerciseId: id(n), sets, reps, weightKg })) });
  }
  await svc.goals.set(c.user.id, id("Bench Press"), 60);
  await svc.goals.set(c.user.id, id("Barbell Squat"), 100);

  // Trainer <-> client through the real invite/accept flow.
  const inv = await trainerSvc.invite({ id: t.user.id, name: "Demo Trainer" }, DEMO_CLIENT);
  await trainerSvc.accept(c.user.id, { relId: inv.relId });
  const tpl = await trainerSvc.createTemplate(t.user.id, {
    name: "Beginner Strength 3-day", description: "Full-body strength base. Add weight when all sets hit the top of the rep range.",
    days: [
      { name: "Day A", exercises: [{ exerciseId: id("Barbell Squat"), sets: 3, reps: 8, weightKg: 50, restSec: 120, instructions: "Depth to parallel." }, { exerciseId: id("Bench Press"), sets: 3, reps: 8, weightKg: 40, restSec: 120, instructions: "" }] },
      { name: "Day B", exercises: [{ exerciseId: id("Romanian Deadlift"), sets: 3, reps: 8, weightKg: 50, restSec: 120, instructions: "" }, { exerciseId: id("Overhead Press"), sets: 3, reps: 8, weightKg: 25, restSec: 90, instructions: "" }] },
    ],
  });
  await trainerSvc.assign({ id: t.user.id, name: "Demo Trainer" }, tpl.id, c.user.id);
  await trainerSvc.addNote(t.user.id, c.user.id, "Good consistency over the last six weeks. Keep squat depth consistent; next target is bench 60 kg.");

  console.log(`Seeded.\n  trainer: ${DEMO_TRAINER}\n  client:  ${DEMO_CLIENT}\n  password (both, demo only): ${DEMO_PASSWORD}`);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e.message ?? e); process.exit(1); });
