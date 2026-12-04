import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, signedIn } from "./helpers";

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp(); });
const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const workout = (over = {}) => ({ date: day(0), title: "Push day", durationMin: 55, notes: "", entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 60 }], ...over });

describe("health and docs", () => {
  it("reports health", async () => { const r = await request(ctx.app).get("/health"); expect(r.status).toBe(200); expect(r.body.status).toBe("ok"); });
});

describe("authentication", () => {
  it("registers, sets an HTTP-only cookie and never returns the password hash", async () => {
    const r = await request(ctx.app).post("/api/auth/register").send({ name: "Asha", email: "asha@x.com", password: "Lift-Heavy42", confirmPassword: "Lift-Heavy42" });
    expect(r.status).toBe(201);
    const cookie = String(r.headers["set-cookie"]);
    expect(cookie).toContain("ft_token="); expect(cookie).toContain("HttpOnly"); expect(cookie).toContain("SameSite=Lax");
    expect(JSON.stringify(r.body)).not.toContain("password");
    expect(r.body.user.role).toBe("user");
  });
  it("rejects duplicate emails, weak passwords and wrong logins", async () => {
    expect((await request(ctx.app).post("/api/auth/register").send({ name: "Asha Rao", email: "asha@x.com", password: "Lift-Heavy42", confirmPassword: "Lift-Heavy42" })).status).toBe(409);
    const weak = await request(ctx.app).post("/api/auth/register").send({ name: "A", email: "b@x.com", password: "short" });
    expect(weak.status).toBe(400); expect(weak.body.code).toBe("validation_error");
    expect((await request(ctx.app).post("/api/auth/login").send({ email: "asha@x.com", password: "wrong-password" })).status).toBe(401);
  });
  it("rejects junk names, weak passwords and throwaway emails", async () => {
    const post = (b: object) => request(ctx.app).post("/api/auth/register").send({ name: "Real Person", email: "real@example.com", password: "Lift-Heavy42", confirmPassword: "Lift-Heavy42", ...b });
    expect((await post({ name: "12345" })).body.error).toMatch(/letters|full name/i);
    expect((await post({ name: "a" })).status).toBe(400);
    expect((await post({ name: "X Æ A-12" })).status).toBe(400);
    expect((await post({ password: "alllowercase1" })).body.error).toMatch(/uppercase/i);
    expect((await post({ password: "NoNumbersHere" })).body.error).toMatch(/number/i);
    expect((await post({ password: "Password123" })).body.error).toMatch(/common/i);
    expect((await post({ email: "someone@mailinator.com" })).body.error).toMatch(/disposable/i);
    expect((await post({ email: "no-at-sign.com" })).status).toBe(400);
    expect((await post({ email: "a..b@example.com" })).status).toBe(400);
    expect((await post({ name: "Mary-Anne O'Neil", email: "mary@example.com" })).status).toBe(201);
  });
  it("protects routes, supports login/me/logout", async () => {
    expect((await request(ctx.app).get("/api/workouts")).status).toBe(401);
    const agent = request.agent(ctx.app);
    expect((await agent.post("/api/auth/login").send({ email: "asha@x.com", password: "Lift-Heavy42" })).status).toBe(200);
    expect((await agent.get("/api/auth/me")).body.user.email).toBe("asha@x.com");
    await agent.post("/api/auth/logout");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
  it("rate limits login attempts", async () => {
    const limited = await buildTestApp({ authLimitMax: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await request(limited.app).post("/api/auth/login").send({ email: "n@x.com", password: "whatever1" })).status);
    expect(codes).toContain(429);
  });
  it("returns JSON for malformed bodies", async () => {
    const r = await request(ctx.app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(r.status).toBe(400); expect(r.body.code).toBe("bad_json");
  });
});

describe("role-based authorization", () => {
  it("blocks normal users from admin routes and exercise management", async () => {
    const u = await signedIn(ctx.app, "plain@x.com");
    expect((await u.get("/api/admin/overview")).status).toBe(403);
    expect((await u.post("/api/exercises").send({ name: "Zercher Squat", muscleGroup: "legs", equipment: "barbell", difficulty: "advanced", isCompound: true })).status).toBe(403);
  });
  it("lets admins manage exercises and users", async () => {
    await ctx.services.auth.ensureAdmin("admin@x.com", "adminpass123");
    const admin = request.agent(ctx.app);
    await admin.post("/api/auth/login").send({ email: "admin@x.com", password: "adminpass123" });
    expect((await admin.get("/api/admin/overview")).body.users).toBeGreaterThan(1);
    const created = await admin.post("/api/exercises").send({ name: "Zercher Squat", muscleGroup: "legs", equipment: "barbell", difficulty: "advanced", isCompound: true });
    expect(created.status).toBe(201);
    expect((await admin.post("/api/exercises").send({ name: "Zercher Squat", muscleGroup: "legs", equipment: "barbell", difficulty: "advanced", isCompound: true })).status).toBe(409);
    expect((await admin.put(`/api/exercises/${created.body.id}`).send({ name: "Zercher Squat", muscleGroup: "legs", equipment: "barbell", difficulty: "intermediate", isCompound: true })).body.difficulty).toBe("intermediate");
    expect((await admin.delete(`/api/exercises/${created.body.id}`)).status).toBe(204);
    const users = await admin.get("/api/admin/users?limit=2");
    expect(users.body.items).toHaveLength(2); expect(users.body.pages).toBeGreaterThan(1);
    const target = users.body.items.find((x: any) => x.email === "asha@x.com");
    expect((await admin.patch(`/api/admin/users/${target.id}/role`).send({ role: "admin" })).status).toBe(200);
    const me = users.body.items.find((x: any) => x.email === "admin@x.com") ?? (await admin.get("/api/admin/users?limit=100")).body.items.find((x: any) => x.email === "admin@x.com");
    expect((await admin.patch(`/api/admin/users/${me.id}/role`).send({ role: "user" })).status).toBe(400);
  });
  it("applies role changes without needing a new login", async () => {
    const a = request.agent(ctx.app);
    await a.post("/api/auth/login").send({ email: "asha@x.com", password: "Lift-Heavy42" });
    expect((await a.get("/api/admin/overview")).status).toBe(200);
  });
});

describe("exercise database", () => {
  it("searches, filters and paginates", async () => {
    const u = await signedIn(ctx.app, "ex@x.com");
    const all = await u.get("/api/exercises?limit=10");
    expect(all.body.items).toHaveLength(10); expect(all.body.total).toBeGreaterThan(25);
    const chest = await u.get("/api/exercises?muscleGroup=chest&limit=50");
    expect(chest.body.items.every((e: any) => e.muscleGroup === "chest")).toBe(true);
    expect((await u.get("/api/exercises?q=squat&limit=50")).body.items.every((e: any) => /squat/i.test(e.name))).toBe(true);
    expect((await u.get("/api/exercises?limit=500")).status).toBe(400);
  });
});

describe("workouts, records and isolation", () => {
  it("creates a workout transactionally and reports a new personal record", async () => {
    const u = await signedIn(ctx.app, "lifter@x.com");
    const r = await u.post("/api/workouts").send(workout());
    expect(r.status).toBe(201);
    expect(r.body.workout.entries[0]).toMatchObject({ exerciseId: 10, weightKg: 60 });
    expect(r.body.newRecords).toHaveLength(1);
    const r2 = await u.post("/api/workouts").send(workout({ date: day(1), entries: [{ exerciseId: 10, sets: 3, reps: 5, weightKg: 50 }] }));
    expect(r2.body.newRecords).toHaveLength(0);
    const r3 = await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 70 }] }));
    expect(r3.body.newRecords[0].weightKg).toBe(70);
    const recs = await u.get("/api/records");
    expect(recs.body[0]).toMatchObject({ exerciseId: 10, weightKg: 70 });
  });
  it("rolls back everything when an entry references a missing exercise", async () => {
    const u = await signedIn(ctx.app, "rollback@x.com");
    const bad = await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 60 }, { exerciseId: 9999, sets: 3, reps: 8, weightKg: 60 }] }));
    expect(bad.status).toBe(400);
    expect((await u.get("/api/workouts")).body.total).toBe(0);
  });
  it("validates input", async () => {
    const u = await signedIn(ctx.app, "valid@x.com");
    expect((await u.post("/api/workouts").send(workout({ entries: [] }))).status).toBe(400);
    expect((await u.post("/api/workouts").send(workout({ date: "yesterday" }))).status).toBe(400);
    expect((await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: 10, sets: 0, reps: 8, weightKg: 60 }] }))).status).toBe(400);
  });
  it("updates, deletes and keeps records in sync", async () => {
    const u = await signedIn(ctx.app, "sync@x.com");
    const made = await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 100 }] }));
    const id = made.body.workout.id;
    const upd = await u.put(`/api/workouts/${id}`).send(workout({ title: "Edited", entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 80 }] }));
    expect(upd.body.title).toBe("Edited");
    expect((await u.get("/api/records")).body[0].weightKg).toBe(80);
    expect((await u.delete(`/api/workouts/${id}`)).status).toBe(204);
    expect((await u.get("/api/records")).body).toHaveLength(0);
    expect((await u.get(`/api/workouts/${id}`)).status).toBe(404);
  });
  it("searches, filters and paginates history", async () => {
    const u = await signedIn(ctx.app, "history@x.com");
    for (let i = 0; i < 5; i++) await u.post("/api/workouts").send(workout({ date: day(i), title: i % 2 ? "Leg day" : "Chest day", entries: [{ exerciseId: i % 2 ? 1 : 10, sets: 3, reps: 8, weightKg: 40 + i }] }));
    const page = await u.get("/api/workouts?limit=2&page=2");
    expect(page.body.items).toHaveLength(2); expect(page.body.total).toBe(5); expect(page.body.pages).toBe(3);
    expect((await u.get("/api/workouts?q=leg")).body.total).toBe(2);
    expect((await u.get("/api/workouts?exerciseId=10")).body.total).toBe(3);
    expect((await u.get(`/api/workouts?from=${day(1)}`)).body.total).toBe(2);
    expect(page.body.items[0].date >= page.body.items[1].date).toBe(true);
  });
  it("never lets one user see or change another user's data", async () => {
    const a = await signedIn(ctx.app, "owner@x.com"); const b = await signedIn(ctx.app, "intruder@x.com");
    const id = (await a.post("/api/workouts").send(workout())).body.workout.id;
    expect((await b.get(`/api/workouts/${id}`)).status).toBe(404);
    expect((await b.put(`/api/workouts/${id}`).send(workout())).status).toBe(404);
    expect((await b.delete(`/api/workouts/${id}`)).status).toBe(404);
    expect((await b.get("/api/workouts")).body.total).toBe(0);
  });
  it("refuses to delete an exercise that has been logged", async () => {
    await ctx.services.auth.ensureAdmin("admin@x.com", "adminpass123");
    const admin = request.agent(ctx.app); await admin.post("/api/auth/login").send({ email: "admin@x.com", password: "adminpass123" });
    expect((await admin.delete("/api/exercises/10")).status).toBe(409);
  });
});

describe("profile, metrics, goals, stats and plan", () => {
  it("computes BMI, BMR, TDEE and a calorie target from the profile", async () => {
    const u = await signedIn(ctx.app, "body@x.com");
    expect((await u.get("/api/profile")).body.metrics).toBeNull();
    const r = await u.put("/api/profile").send({ age: 30, sex: "male", heightCm: 180, weightKg: 80, activityLevel: "moderate", goal: "build_muscle", experience: "intermediate", daysPerWeek: 4, sessionMinutes: 60 });
    expect(r.body.metrics).toMatchObject({ bmi: 24.7, bmr: 1780, tdee: 2759, calorieTarget: 3059 });
    expect((await u.put("/api/profile").send({ age: 5 })).status).toBe(400);
  });
  it("tracks goal progress and updates an existing goal", async () => {
    const u = await signedIn(ctx.app, "goals@x.com");
    await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: 10, sets: 3, reps: 5, weightKg: 80 }] }));
    await u.post("/api/goals").send({ exerciseId: 10, targetKg: 100 });
    await u.post("/api/goals").send({ exerciseId: 10, targetKg: 160 });
    const goals = (await u.get("/api/goals")).body;
    expect(goals).toHaveLength(1); expect(goals[0]).toMatchObject({ targetKg: 160, bestKg: 80, progress: 50, achieved: false });
    expect((await u.delete(`/api/goals/${goals[0].id}`)).status).toBe(204);
  });
  it("returns summary, weekly volume, muscle split and progress", async () => {
    const u = await signedIn(ctx.app, "stats@x.com");
    for (const n of [0, 1, 2]) await u.post("/api/workouts").send(workout({ date: day(n), entries: [{ exerciseId: 10, sets: 3, reps: 8, weightKg: 60 + n }] }));
    const s = (await u.get(`/api/stats/summary?today=${day(0)}`)).body;
    expect(s).toMatchObject({ totalWorkouts: 3, streak: 3, personalRecords: 1, avgMinutes: 55 });
    expect(s.totalVolumeKg).toBe(3 * 8 * 60 + 3 * 8 * 61 + 3 * 8 * 62);
    const w = (await u.get(`/api/stats/weekly?today=${day(0)}`)).body;
    expect(w).toHaveLength(8); expect(w.reduce((t: number, x: any) => t + x.volumeKg, 0)).toBe(s.totalVolumeKg);
    expect((await u.get(`/api/stats/muscles?today=${day(0)}`)).body[0].muscleGroup).toBe("chest");
    expect((await u.get("/api/stats/progress/10")).body).toHaveLength(3);
  });
  it("generates a personalised plan that adapts to history", async () => {
    const u = await signedIn(ctx.app, "plan@x.com");
    await u.put("/api/profile").send({ goal: "strength", experience: "intermediate", daysPerWeek: 3, sessionMinutes: 60 });
    const fresh = (await u.get("/api/plan")).body;
    expect(fresh.sessions).toHaveLength(3); expect(fresh.sessions[0].exercises.length).toBeGreaterThanOrEqual(3);
    const benchId = 10;
    await u.post("/api/workouts").send(workout({ entries: [{ exerciseId: benchId, sets: 4, reps: 5, weightKg: 80 }] }));
    // A steady routine (3 sessions in 14 days vs 3/week asked) so progression is not held back by missed workouts.
    for (const d of [3, 6]) await u.post("/api/workouts").send(workout({ date: day(d), entries: [{ exerciseId: 1, sets: 3, reps: 8, weightKg: 40 }] }));
    const plan = (await u.get("/api/plan")).body;
    const bench = plan.sessions.flatMap((s: any) => s.exercises).find((e: any) => e.exerciseId === benchId);
    if (bench) expect(bench.weightKg).toBe(82.5);
    expect(plan.basedOn.exercisesWithHistory).toBe(2);
  });
});
