import pg from "pg";
import { newDb } from "pg-mem";
import request from "supertest";
import { createApp } from "../src/app";
import type { Db } from "../src/db";
import { migrate } from "../src/db";
import { DevMailer } from "../src/mail/mailer";
import { seedExercises } from "../src/seed";
import { makeServices } from "../src/services";

export const PASSWORD = "Lift-Heavy42";

/** pg-mem names inline CHECK constraints differently from PostgreSQL; widen the role check up-front so 002 behaves the same. */
const forPgMem = (sql: string) => sql.replace("CHECK (role IN ('user','admin'))", "CHECK (role IN ('user','trainer','admin'))");

/**
 * Default: in-memory Postgres (pg-mem), no setup. Set TEST_DATABASE_URL to run the identical suite against a real PostgreSQL database (a throwaway schema is created per app).
 */
export async function buildTestApp(opts: Record<string, unknown> = {}) {
  let pool: Db;
  if (process.env.TEST_DATABASE_URL) {
    pg.types.setTypeParser(1082, (v) => v); pg.types.setTypeParser(1700, (v) => parseFloat(v)); pg.types.setTypeParser(20, (v) => parseInt(v, 10));
    // Each buildTestApp gets its own schema so test files never see each other's rows (pg-mem gives this for free).
    const schema = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`); await admin.end();
    pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 5, options: `-c search_path=${schema}` }) as unknown as Db;
    await migrate(pool);
  } else {
    const { Pool } = newDb().adapters.createPg();
    pool = new Pool() as unknown as Db;
    await migrate(pool, undefined, forPgMem);
  }
  await seedExercises(pool);
  const mailer = new DevMailer();
  const services = makeServices(pool, mailer);
  const app = createApp(pool, { authLimitMax: 1000, mailLimitMax: 1000, apiLimitMax: 100000, mailer, ...opts });
  return { app, pool, services, mailer };
}

type App = ReturnType<typeof createApp>;
let counter = 0;
/** Registers a user and returns a cookie-keeping agent, like a browser. */
export async function signedIn(app: App, email: string, name = "Test User", extra: Record<string, unknown> = {}) {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/register").send({ name, email, password: PASSWORD, confirmPassword: PASSWORD, ...extra });
  if (res.status !== 201) throw new Error("register failed: " + JSON.stringify(res.body));
  return agent;
}
export const uniqueEmail = (p = "u") => `${p}${++counter}-${Date.now()}@example.com`;

/** Pulls the ?token= value out of the most recent email sent to an address. */
export function tokenFrom(mailer: DevMailer, to: string): string {
  const mail = mailer.last(to);
  const m = mail?.text.match(/token=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error("no token email for " + to);
  return m[1];
}
export async function verified(app: App, pool: Db, mailer: DevMailer, email: string, name = "Test User", extra: Record<string, unknown> = {}) {
  const agent = await signedIn(app, email, name, extra);
  const r = await request(app).post("/api/auth/verify-email").send({ token: tokenFrom(mailer, email) });
  if (r.status !== 200) throw new Error("verify failed " + JSON.stringify(r.body));
  return agent;
}
