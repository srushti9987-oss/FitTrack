import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, PASSWORD, signedIn, tokenFrom, uniqueEmail, verified } from "./helpers";

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp(); });
type Agent = ReturnType<typeof request.agent>;
const userId = async (email: string) => (await ctx.pool.query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id as number;
const trainer = (name = "Coach Carter") => { const email = uniqueEmail("t"); return verified(ctx.app, ctx.pool, ctx.mailer, email, name, { accountType: "trainer" }).then((a) => ({ a, email })); };
/** trainer invites a fresh client who registers, verifies and accepts. Returns the client's agent. */
async function connect(t: { a: Agent; email: string }, name = "Client Person") {
  const email = uniqueEmail("c");
  const inv = await t.a.post("/api/trainer/clients/invite").send({ email });
  expect(inv.status).toBe(201);
  const token = tokenFrom(ctx.mailer, email);
  const c = await verified(ctx.app, ctx.pool, ctx.mailer, email, name);
  expect((await c.post("/api/invitations/accept").send({ token })).status).toBe(200);
  return { c, email, id: await userId(email), relId: inv.body.relId as number };
}
const plan = async (exerciseId = 1) => ({ name: "Upper/Lower", description: "4 day split", days: [{ name: "Day A", exercises: [{ exerciseId, sets: 4, reps: 8, weightKg: 60, restSec: 120, instructions: "Brace" }] }, { name: "Day B", exercises: [{ exerciseId: exerciseId + 1, sets: 3, reps: 10, weightKg: null }] }] });

describe("invitations", () => {
  it("runs invite → email → accept and activates the relationship; token is never exposed and only its hash is stored", async () => {
    const t = await trainer();
    const email = uniqueEmail("c");
    const inv = await t.a.post("/api/trainer/clients/invite").send({ email, note: "hi" });
    expect(inv.status).toBe(201); expect(JSON.stringify(inv.body)).not.toMatch(/token/i);
    const token = tokenFrom(ctx.mailer, email);
    const row = (await ctx.pool.query("SELECT invite_token_hash, status FROM trainer_clients WHERE id = $1", [inv.body.relId])).rows[0];
    expect(row.status).toBe("PENDING"); expect(row.invite_token_hash).toHaveLength(64); expect(row.invite_token_hash).not.toBe(token);
    const preview = await request(ctx.app).get("/api/invitations/preview").query({ token });
    expect(preview.body.trainerName).toBe("Coach Carter"); expect(preview.body.maskedEmail).not.toBe(email);
    expect((await request(ctx.app).get("/api/invitations/preview").query({ token: "x".repeat(40) })).status).toBe(404);
    const c = await verified(ctx.app, ctx.pool, ctx.mailer, email, "New Client");
    expect((await c.get("/api/invitations/mine")).body.items).toHaveLength(1);
    expect((await c.post("/api/invitations/accept").send({ token })).status).toBe(200);
    expect((await c.post("/api/invitations/accept").send({ token })).status).toBe(404);        // single use
    expect((await c.get("/api/auth/me")).body.user.isClient).toBe(true);
    expect((await c.get("/api/client/trainers")).body.items[0].name).toBe("Coach Carter");
    const list = (await t.a.get("/api/trainer/clients")).body.items;
    expect(list.find((x: any) => x.email === email).status).toBe("ACTIVE");
  });
  it("rejects wrong-email acceptance, unverified acceptance, expired tokens and duplicates", async () => {
    const t = await trainer(); const email = uniqueEmail("c");
    await t.a.post("/api/trainer/clients/invite").send({ email });
    const token = tokenFrom(ctx.mailer, email);
    expect((await t.a.post("/api/trainer/clients/invite").send({ email })).status).toBe(409);
    const other = await verified(ctx.app, ctx.pool, ctx.mailer, uniqueEmail("o"));
    expect((await other.post("/api/invitations/accept").send({ token })).status).toBe(403);
    const unverified = await signedIn(ctx.app, email);
    const r = await unverified.post("/api/invitations/accept").send({ token });
    expect(r.status).toBe(403); expect(r.body.code).toBe("email_not_verified");
    expect((await unverified.get("/api/invitations/mine")).body.needsVerification).toBe(true);
    await ctx.pool.query("UPDATE trainer_clients SET invite_expires_at = now() - interval '1 minute' WHERE invite_email = $1", [email]);
    await request(ctx.app).post("/api/auth/verify-email").send({ token: tokenFrom(ctx.mailer, email) });
    expect((await unverified.post("/api/invitations/accept").send({ token })).status).toBe(404);
  });
  it("blocks unverified trainers, non-trainers and self-invites", async () => {
    const un = await signedIn(ctx.app, uniqueEmail(), "Unverified Coach", { accountType: "trainer" });
    const r = await un.post("/api/trainer/clients/invite").send({ email: "x@example.com" });
    expect(r.status).toBe(403); expect(r.body.code).toBe("email_not_verified");
    const plain = await verified(ctx.app, ctx.pool, ctx.mailer, uniqueEmail());
    expect((await plain.post("/api/trainer/clients/invite").send({ email: "x@example.com" })).status).toBe(403);
    expect((await plain.get("/api/trainer/clients")).status).toBe(403);
    const t = await trainer();
    expect((await t.a.post("/api/trainer/clients/invite").send({ email: t.email })).status).toBe(400);
    expect((await t.a.post("/api/trainer/clients/invite").send({ email: "not-an-email" })).status).toBe(400);
  });
  it("decline, revoke pending, resend cooldown", async () => {
    const t = await trainer(); const email = uniqueEmail("c");
    const inv = await t.a.post("/api/trainer/clients/invite").send({ email });
    expect((await t.a.post(`/api/trainer/clients/${inv.body.relId}/resend`)).status).toBe(429);
    await ctx.pool.query("UPDATE trainer_clients SET invite_expires_at = now() + interval '10 days' WHERE id = $1", [inv.body.relId]);
    const first = tokenFrom(ctx.mailer, email);
    expect((await t.a.post(`/api/trainer/clients/${inv.body.relId}/resend`)).status).toBe(200);
    expect(tokenFrom(ctx.mailer, email)).not.toBe(first);
    const c = await verified(ctx.app, ctx.pool, ctx.mailer, email);
    expect((await c.post(`/api/invitations/${inv.body.relId}/decline`)).status).toBe(204);
    expect((await c.post("/api/invitations/accept").send({ relId: inv.body.relId })).status).toBe(404);
  });
  it("enforces the plan client limit", async () => {
    const t = await trainer();
    await ctx.pool.query("INSERT INTO subscriptions (user_id, plan, status) VALUES ($1,'trainer','active')", [await userId(t.email)]);
    for (let i = 0; i < 15; i++) await ctx.pool.query("INSERT INTO trainer_clients (trainer_id, invite_email, status) VALUES ($1,$2,'PENDING')", [await userId(t.email), `fill${i}@example.com`]);
    const r = await t.a.post("/api/trainer/clients/invite").send({ email: uniqueEmail("over") });
    expect(r.status).toBe(402); expect(r.body.code).toBe("plan_limit");
  });
});

describe("client access and isolation", () => {
  it("trainer sees only their own clients; other trainers and clients get 404/403", async () => {
    const t1 = await trainer(); const t2 = await trainer("Other Coach");
    const c = await connect(t1);
    for (const path of ["", "/workouts", "/nutrition", "/progress", "/notes", "/plans"]) {
      expect((await t1.a.get(`/api/trainer/clients/${c.id}${path}`)).status).toBe(200);
      expect((await t2.a.get(`/api/trainer/clients/${c.id}${path}`)).status).toBe(404);
      expect((await c.c.get(`/api/trainer/clients/${c.id}${path}`)).status).toBe(403);
    }
    expect((await t2.a.post(`/api/trainer/clients/${c.id}/notes`).send({ body: "sneaky" })).status).toBe(404);
    expect((await t2.a.delete(`/api/trainer/clients/${c.relId}`)).status).toBe(404);          // cannot revoke someone else's relationship
    expect((await t2.a.get("/api/trainer/clients")).body.items.some((x: any) => x.clientId === c.id)).toBe(false);
    expect((await request(ctx.app).get(`/api/trainer/clients/${c.id}`)).status).toBe(401);
  });
  it("revoking cuts access immediately and the client can also leave", async () => {
    const t = await trainer(); const c = await connect(t);
    expect((await t.a.get(`/api/trainer/clients/${c.id}/workouts`)).status).toBe(200);
    expect((await t.a.delete(`/api/trainer/clients/${c.relId}`)).status).toBe(204);
    expect((await t.a.get(`/api/trainer/clients/${c.id}/workouts`)).status).toBe(404);
    expect((await t.a.post(`/api/trainer/clients/${c.id}/notes`).send({ body: "x" })).status).toBe(404);
    expect((await c.c.get("/api/auth/me")).body.user.isClient).toBe(false);
    const t2 = await trainer(); const c2 = await connect(t2);
    expect((await c2.c.delete(`/api/client/trainers/${c2.relId}`)).status).toBe(204);
    expect((await t2.a.get(`/api/trainer/clients/${c2.id}`)).status).toBe(404);
    expect((await c2.c.delete(`/api/client/trainers/${c2.relId}`)).status).toBe(404);
  });
  it("shows client data to the trainer: workouts, nutrition adherence, progress", async () => {
    const t = await trainer(); const c = await connect(t);
    await c.c.put("/api/profile").send({ age: 30, sex: "male", heightCm: 180, weightKg: 80, activityLevel: "moderate", goal: "maintain", experience: "intermediate", daysPerWeek: 3, sessionMinutes: 60 });
    const today = new Date().toISOString().slice(0, 10);
    await c.c.post("/api/workouts").send({ date: today, title: "Push", entries: [{ exerciseId: 1, sets: 3, reps: 5, weightKg: 100 }] });
    const target = (await t.a.get(`/api/trainer/clients/${c.id}`)).body.metrics.calorieTarget;
    await ctx.pool.query("INSERT INTO food_logs (user_id, logged_on, label, calories) VALUES ($1,$2,'Meal',$3)", [c.id, today, target]);
    await ctx.pool.query("INSERT INTO progress_logs (user_id, logged_on, weight_kg) VALUES ($1,$2,80)", [c.id, today]);
    const w = (await t.a.get(`/api/trainer/clients/${c.id}/workouts`)).body;
    expect(w.total).toBe(1); expect(w.items[0].entries[0].weightKg).toBe(100);
    const n = (await t.a.get(`/api/trainer/clients/${c.id}/nutrition`)).body;
    expect(n.adherencePct).toBe(100); expect(n.days[0].calories).toBe(target);
    const p = (await t.a.get(`/api/trainer/clients/${c.id}/progress`)).body;
    expect(p.weights).toHaveLength(1); expect(p.strength[0].series[0].e1rm).toBeGreaterThan(100);
    const row = (await t.a.get("/api/trainer/clients")).body.items.find((x: any) => x.clientId === c.id);
    expect(row.workoutsLast14d).toBe(1); expect(row.workoutAdherencePct).toBe(17); expect(row.nutritionAdherencePct).toBe(100);
    const ov = (await t.a.get("/api/trainer/overview")).body;
    expect(ov.totalClients).toBe(1); expect(ov.recentActivity[0].title).toBe("Push");
  });
  it("flags clients needing attention and supports search/filter", async () => {
    const t = await trainer(); const c = await connect(t, "Zed Quiet");
    await ctx.pool.query("UPDATE trainer_clients SET accepted_at = now() - interval '30 days' WHERE id = $1", [c.relId]);
    const items = (await t.a.get("/api/trainer/clients?attention=1")).body.items;
    expect(items).toHaveLength(1); expect(items[0].attentionReasons).toEqual(["No workouts logged yet"]);
    expect((await t.a.get("/api/trainer/clients?q=zed")).body.items).toHaveLength(1);
    expect((await t.a.get("/api/trainer/clients?q=nomatch")).body.items).toHaveLength(0);
    expect((await t.a.get("/api/trainer/clients?status=PENDING")).body.items).toHaveLength(0);
    expect((await t.a.get("/api/trainer/overview")).body.needingAttention.count).toBe(1);
  });
  it("keeps notes private to the trainer", async () => {
    const t = await trainer(); const c = await connect(t);
    const n = await t.a.post(`/api/trainer/clients/${c.id}/notes`).send({ body: "Knee is tender, avoid deep squats" });
    expect(n.status).toBe(201);
    expect((await t.a.post(`/api/trainer/clients/${c.id}/notes`).send({ body: "  " })).status).toBe(400);
    expect((await t.a.get(`/api/trainer/clients/${c.id}/notes`)).body.items).toHaveLength(1);
    for (const p of ["/api/profile", "/api/client/trainers", "/api/plans/assigned", "/api/invitations/mine"]) expect(JSON.stringify((await c.c.get(p)).body)).not.toContain("tender");
    expect((await t.a.delete(`/api/trainer/clients/${c.id}/notes/${n.body.id}`)).status).toBe(204);
    expect((await t.a.delete(`/api/trainer/clients/${c.id}/notes/${n.body.id}`)).status).toBe(404);
  });
});

describe("plans", () => {
  it("creates, validates, updates and archives templates owned by the trainer only", async () => {
    const t = await trainer(); const t2 = await trainer("Other");
    expect((await t.a.post("/api/trainer/plans").send({ ...(await plan()), days: [] })).status).toBe(400);
    expect((await t.a.post("/api/trainer/plans").send(await plan(99999))).status).toBe(400);
    const created = await t.a.post("/api/trainer/plans").send(await plan());
    expect(created.status).toBe(201); expect(created.body.days).toHaveLength(2); expect(created.body.days[0].exercises[0].name).toBeTruthy();
    expect((await t2.a.get(`/api/trainer/plans/${created.body.id}`)).status).toBe(404);
    expect((await t2.a.put(`/api/trainer/plans/${created.body.id}`).send(await plan())).status).toBe(404);
    expect((await t2.a.delete(`/api/trainer/plans/${created.body.id}`)).status).toBe(404);
    const upd = await t.a.put(`/api/trainer/plans/${created.body.id}`).send({ ...(await plan()), name: "Renamed", days: [(await plan()).days[0]] });
    expect(upd.body.name).toBe("Renamed"); expect(upd.body.days).toHaveLength(1);
    expect((await t.a.get("/api/trainer/plans")).body.items).toHaveLength(1);
    expect((await t.a.delete(`/api/trainer/plans/${created.body.id}`)).status).toBe(204);
    expect((await t.a.get("/api/trainer/plans")).body.items).toHaveLength(0);
  });
  it("assigns a copy to an active client, notifies them, tracks completion, and isolates it", async () => {
    const t = await trainer(); const c = await connect(t); const stranger = await signedIn(ctx.app, uniqueEmail());
    const tpl = (await t.a.post("/api/trainer/plans").send(await plan())).body;
    const outsider = await trainer("Outsider");
    expect((await outsider.a.post(`/api/trainer/plans/${tpl.id}/assign`).send({ clientId: c.id })).status).toBe(404);
    expect((await t.a.post(`/api/trainer/plans/${tpl.id}/assign`).send({ clientId: await userId(t.email) })).status).toBe(404);   // trainer is not their own client
    const a = await t.a.post(`/api/trainer/plans/${tpl.id}/assign`).send({ clientId: c.id });
    expect(a.status).toBe(201); expect(a.body.id).not.toBe(tpl.id); expect(a.body.clientId).toBe(c.id);
    expect((await ctx.pool.query("SELECT source_plan_id FROM workout_plans WHERE id = $1", [a.body.id])).rows[0].source_plan_id).toBe(tpl.id);
    await t.a.put(`/api/trainer/plans/${tpl.id}`).send({ ...(await plan()), name: "Template changed later" });
    expect((await c.c.get(`/api/plans/assigned/${a.body.id}`)).body.name).toBe("Upper/Lower");   // assignment is a snapshot
    expect((await ctx.pool.query("SELECT 1 FROM notifications WHERE user_id = $1 AND type = 'plan_assigned'", [c.id])).rowCount).toBe(1);
    const mine = (await c.c.get("/api/plans/assigned")).body.items;
    expect(mine).toHaveLength(1); expect(mine[0].days[0].completedThisWeek).toBe(false);
    expect((await stranger.get(`/api/plans/assigned/${a.body.id}`)).status).toBe(404);
    expect((await stranger.get(`/api/plans/days/${mine[0].days[0].id}`)).status).toBe(404);
    const day = (await c.c.get(`/api/plans/days/${mine[0].days[0].id}`)).body;
    expect(day.exercises[0]).toMatchObject({ sets: 4, reps: 8, weightKg: 60, restSec: 120 });
    // completion via POST /workouts with planDayId
    const today = new Date().toISOString().slice(0, 10);
    const w = await c.c.post("/api/workouts").send({ date: today, title: "Day A", planDayId: day.dayId, entries: [{ exerciseId: 1, sets: 4, reps: 8, weightKg: 60 }] });
    expect(w.status).toBe(201);
    const after = (await c.c.get(`/api/plans/assigned/${a.body.id}`)).body;
    expect(after.days[0].completedThisWeek).toBe(true); expect(after.days[0].timesCompleted).toBe(1); expect(after.days[1].completedThisWeek).toBe(false);
    expect((await t.a.get(`/api/trainer/clients/${c.id}/plans`)).body.items[0].days[0].timesCompleted).toBe(1);
    // someone else's plan day cannot be attached to a workout
    expect((await stranger.post("/api/workouts").send({ date: today, title: "Sneaky", planDayId: day.dayId, entries: [{ exerciseId: 1, sets: 1, reps: 1, weightKg: 1 }] })).status).toBe(400);
    expect((await stranger.get("/api/workouts")).body.total).toBe(0);
  });
});
