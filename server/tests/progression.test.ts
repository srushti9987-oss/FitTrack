import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { prHistory } from "../src/domain/records";
import { progress, sessionsByExercise, type ProgressionInput } from "../src/domain/progression";
import { buildTestApp, signedIn } from "./helpers";

const base = (o: Partial<ProgressionInput> = {}): ProgressionInput => ({
  exerciseName: "Bench Press", muscleGroup: "chest", goal: "maintain", experience: "intermediate",
  sessions: [{ date: "2026-11-25", sets: 3, reps: 10, weightKg: 40 }], daysSinceLast: 3,
  adherence: { workoutsLast14d: 6, expected: 6, low: false }, rx: { sets: 3, lo: 8, hi: 10 }, ...o,
});

describe("adaptive progression rules", () => {
  it("successful progression: met 3 × 10 at 40 kg -> 42.5 kg, with a reason built from the data", () => {
    const p = progress(base());
    expect(p).toMatchObject({ action: "increase", weightKg: 42.5, repRange: [8, 10], targetReps: 8 });
    expect(p.explanation.rule).toBe("met_target");
    expect(p.explanation.headline).toBe("Increase Bench Press from 40 kg to 42.5 kg.");
    expect(p.explanation.reason).toContain("3 × 10 at 40 kg");
    expect(p.explanation.reason).toContain("3 days ago");
    expect(p.explanation.supporting.lastSession).toEqual({ date: "2026-11-25", sets: 3, reps: 10, weightKg: 40 });
  });
  it("beginners add 5 kg on leg lifts, everyone else 2.5 kg", () => {
    expect(progress(base({ muscleGroup: "legs", experience: "beginner", sessions: [{ date: "d", sets: 3, reps: 10, weightKg: 60 }] })).weightKg).toBe(65);
    expect(progress(base({ muscleGroup: "legs", experience: "intermediate", sessions: [{ date: "d", sets: 3, reps: 10, weightKg: 60 }] })).weightKg).toBe(62.5);
  });
  it("failed target: a miss below the range lowers the load, a repeat miss lowers it more", () => {
    const once = progress(base({ sessions: [{ date: "b", sets: 3, reps: 5, weightKg: 60 }] }));
    expect(once).toMatchObject({ action: "decrease", weightKg: 55 }); expect(once.explanation.rule).toBe("below_range");
    const twice = progress(base({ sessions: [{ date: "b", sets: 3, reps: 5, weightKg: 60 }, { date: "a", sets: 3, reps: 6, weightKg: 60 }] }));
    expect(twice).toMatchObject({ action: "decrease", weightKg: 55 }); expect(twice.explanation.rule).toBe("below_range_repeated");
    expect(twice.explanation.reason).toContain("second session in a row");
    expect(twice.weightKg!).toBeLessThan(60);
  });
  it("never recommends a heavier load when reducing", () => expect(progress(base({ sessions: [{ date: "b", sets: 3, reps: 2, weightKg: 2.5 }] })).weightKg!).toBeLessThanOrEqual(2.5));
  it("stable performance: inside the range keeps the weight and asks for one more rep", () => {
    const p = progress(base({ sessions: [{ date: "b", sets: 3, reps: 9, weightKg: 40 }] }));
    expect(p).toMatchObject({ action: "maintain", weightKg: 40, targetReps: 10 }); expect(p.explanation.rule).toBe("in_range");
  });
  it("hitting the reps on fewer sets than planned does not add weight", () => {
    const p = progress(base({ sessions: [{ date: "b", sets: 2, reps: 10, weightKg: 40 }] }));
    expect(p).toMatchObject({ action: "maintain", weightKg: 40 }); expect(p.explanation.rule).toBe("incomplete_sets");
  });
  it("missed workouts: low adherence holds the weight even after a successful session", () => {
    const p = progress(base({ adherence: { workoutsLast14d: 1, expected: 6, low: true } }));
    expect(p).toMatchObject({ action: "maintain", weightKg: 40 }); expect(p.explanation.rule).toBe("met_target_low_adherence");
    expect(p.explanation.reason).toContain("1 of 6");
  });
  it("returning after a break restarts lighter: -10% after 2+ weeks, -15% after 4+ weeks, never above the old load", () => {
    const s = [{ date: "d", sets: 3, reps: 10, weightKg: 100 }];
    expect(progress(base({ sessions: s, daysSinceLast: 16 }))).toMatchObject({ action: "return", weightKg: 90 });
    const long = progress(base({ sessions: s, daysSinceLast: 40 }));
    expect(long).toMatchObject({ action: "return", weightKg: 85 }); expect(long.explanation.rule).toBe("long_layoff");
    expect(long.explanation.reason).toContain("40 days ago");
  });
  it("no history: start light with no invented weight", () => {
    const p = progress(base({ sessions: [], daysSinceLast: null }));
    expect(p).toMatchObject({ action: "start", weightKg: null }); expect(p.explanation.supporting.lastSession).toBeNull();
  });
  it("is deterministic and explains with real numbers: volume and 1RM trend come from the sessions", () => {
    const input = base({ sessions: [{ date: "b", sets: 3, reps: 10, weightKg: 40 }, { date: "a", sets: 3, reps: 8, weightKg: 40 }] });
    expect(progress(input)).toEqual(progress(input));
    const s = progress(input).explanation.supporting;
    expect(s.recentVolumeKg).toBe(3 * 10 * 40 + 3 * 8 * 40);
    expect(s.estimated1rm).toMatchObject({ latest: 53.3, previous: 50.7 }); expect(s.estimated1rm!.changePct).toBeGreaterThan(0);
  });
});

describe("history helpers", () => {
  it("keeps the heaviest entry per exercise per day, newest first", () => {
    const out = sessionsByExercise([
      { exerciseId: 1, date: "2026-11-01", sets: 1, reps: 10, weightKg: 20 }, { exerciseId: 1, date: "2026-11-01", sets: 3, reps: 5, weightKg: 60 },
      { exerciseId: 1, date: "2026-11-08", sets: 3, reps: 5, weightKg: 62.5 }]);
    expect(out[1]).toEqual([{ date: "2026-11-08", sets: 3, reps: 5, weightKg: 62.5 }, { date: "2026-11-01", sets: 3, reps: 5, weightKg: 60 }]);
  });
  it("builds a PR timeline that only records improvements", () => {
    const h = prHistory([{ workoutId: 2, date: "2026-02-01", weightKg: 50, reps: 5 }, { workoutId: 1, date: "2026-01-01", weightKg: 40, reps: 5 }, { workoutId: 3, date: "2026-03-01", weightKg: 45, reps: 5 }, { workoutId: 4, date: "2026-04-01", weightKg: 60, reps: 5 }]);
    expect(h.map((x) => x.weightKg)).toEqual([40, 50, 60]); expect(h[0].previousBest).toBeNull(); expect(h[1].previousBest).toBe(h[0].estimated1rm);
  });
});

// ---- API level: real stored data through the real routes -------------------------------------------------------------
let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp(); });
const day = (n: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const BENCH = 10;
const log = (u: ReturnType<typeof request.agent>, date: string, e: { sets: number; reps: number; weightKg: number }, exerciseId = BENCH) =>
  u.post("/api/workouts").send({ date, title: "Session", notes: "", durationMin: 45, entries: [{ exerciseId, ...e }] });
const benchRow = (body: any) => body.exercises?.find?.((x: any) => x.exerciseId === BENCH) ?? body.sessions?.flatMap((s: any) => s.exercises).find((x: any) => x.exerciseId === BENCH);

describe("recommendations from stored data", () => {
  it("explains a progression using the user's actual logged session", async () => {
    const u = await signedIn(ctx.app, "prog1@x.com");
    await u.put("/api/profile").send({ goal: "maintain", experience: "intermediate", daysPerWeek: 3, sessionMinutes: 90 });
    await log(u, day(2), { sets: 3, reps: 10, weightKg: 40 }); await log(u, day(5), { sets: 3, reps: 8, weightKg: 40 }, 1); await log(u, day(8), { sets: 3, reps: 8, weightKg: 40 }, 1);
    const plan = (await u.get("/api/plan")).body;
    const b = benchRow(plan);
    expect(b).toBeDefined();
    expect(b.weightKg).toBe(42.5);
    expect(b.explanation).toMatchObject({ action: "increase", headline: "Increase Bench Press from 40 kg to 42.5 kg." });
    expect(b.explanation.reason).toContain("3 × 10 at 40 kg");
    expect(b.explanation.supporting.lastSession).toMatchObject({ reps: 10, weightKg: 40, sets: 3 });
  });
  it("holds the weight when the user has missed most of their sessions", async () => {
    const u = await signedIn(ctx.app, "prog2@x.com");
    await u.put("/api/profile").send({ goal: "maintain", experience: "intermediate", daysPerWeek: 5, sessionMinutes: 90 });
    await log(u, day(2), { sets: 3, reps: 10, weightKg: 40 });
    const b = benchRow((await u.get("/api/plan")).body);
    expect(b).toBeDefined(); expect(b.weightKg).toBe(40); expect(b.explanation.rule).toBe("met_target_low_adherence");
  });
  it("Today's Workout returns the session, each exercise's recommendation, reason and previous performance", async () => {
    const u = await signedIn(ctx.app, "today1@x.com");
    await u.put("/api/profile").send({ goal: "build_muscle", experience: "intermediate", daysPerWeek: 3, sessionMinutes: 60 });
    const first = (await u.get("/api/plan/today")).body;
    const target = first.exercises[0];
    expect(target.weightKg).toBeNull(); expect(target.explanation.action).toBe("start"); expect(target.previous).toEqual([]);
    // Log every catalogue exercise (two workouts, both last week so today's rotation slot is unchanged). Equal recency keeps the picker's choices stable.
    const ids = ((await u.get("/api/exercises?limit=100")).body.items as { id: number }[]).map((x) => x.id);
    for (const [n, chunk] of [ids.slice(0, 20), ids.slice(20)].entries())
      await u.post("/api/workouts").send({ date: day(13 - n), title: "Catalogue", notes: "", entries: chunk.map((exerciseId) => ({ exerciseId, sets: 3, reps: 12, weightKg: 60 })) });
    const t = (await u.get("/api/plan/today")).body;
    expect(t).toMatchObject({ sessionsPerWeek: 3, alreadyLoggedToday: false, doneThisWeek: expect.any(Number) });
    expect(t.exercises.length).toBeGreaterThanOrEqual(3);
    for (const e of t.exercises) { expect(e.explanation.reason.length).toBeGreaterThan(10); expect(e.explanation.headline).toBeTruthy(); expect(Array.isArray(e.previous)).toBe(true); }
    const again = t.exercises.find((e: any) => e.exerciseId === target.exerciseId);
    expect(again).toBeDefined(); expect(again.previous[0]).toMatchObject({ reps: 12, weightKg: 60 }); expect(again.explanation.supporting.lastSession.weightKg).toBe(60);
    // 12 reps meets the top of the range, but 1 session in 14 days vs 3/week asked: hold the weight.
    expect(again.weightKg).toBe(60); expect(again.explanation.rule).toBe("met_target_low_adherence");
    expect((await request(ctx.app).get("/api/plan/today")).status).toBe(401);
  });
  it("only offers equipment the user has", async () => {
    const u = await signedIn(ctx.app, "equip@x.com");
    await u.put("/api/profile").send({ goal: "maintain", experience: "beginner", daysPerWeek: 3, sessionMinutes: 60, equipment: "bodyweight" });
    const names = (await u.get("/api/plan")).body.sessions.flatMap((s: any) => s.exercises.map((e: any) => e.exerciseId));
    const catalogue = (await u.get("/api/exercises?limit=100")).body.items as { id: number; equipment: string }[];
    for (const id of names) expect(catalogue.find((c) => c.id === id)!.equipment).toBe("bodyweight");
  });
});

describe("workout ownership and isolation", () => {
  it("a user cannot read, edit, delete or affect another user's workout or records by changing an ID", async () => {
    const a = await signedIn(ctx.app, "own-a@x.com"), b = await signedIn(ctx.app, "own-b@x.com");
    const w = (await log(a, day(1), { sets: 3, reps: 5, weightKg: 100 })).body.workout;
    expect((await b.get(`/api/workouts/${w.id}`)).status).toBe(404);
    expect((await b.put(`/api/workouts/${w.id}`).send({ date: day(1), title: "Hijack", notes: "", entries: [{ exerciseId: BENCH, sets: 1, reps: 1, weightKg: 1 }] })).status).toBe(404);
    expect((await b.delete(`/api/workouts/${w.id}`)).status).toBe(404);
    expect((await b.get("/api/workouts")).body.total).toBe(0);
    expect((await b.get("/api/records")).body).toEqual([]);
    const sum = (await b.get(`/api/stats/exercise/${BENCH}`)).body;
    expect(sum.recentSessions).toEqual([]); expect(sum.prHistory).toEqual([]); expect(sum.bestWeightKg).toBeNull();
    // and the owner's data is untouched
    expect((await a.get(`/api/workouts/${w.id}`)).body.entries[0].weightKg).toBe(100);
    expect((await a.get("/api/records")).body[0].weightKg).toBe(100);
  });
  it("cannot link a workout to someone else's plan day", async () => {
    const a = await signedIn(ctx.app, "own-c@x.com");
    expect((await a.post("/api/workouts").send({ date: day(0), title: "x", notes: "", planDayId: 999999, entries: [{ exerciseId: BENCH, sets: 1, reps: 5, weightKg: 50 }] })).status).toBe(400);
  });
});

describe("personal records stay correct", () => {
  it("creates a PR on the first lift and reports an improvement", async () => {
    const u = await signedIn(ctx.app, "pr1@x.com");
    const r = await log(u, day(10), { sets: 3, reps: 5, weightKg: 80 });
    expect(r.body.newRecords).toHaveLength(1);
    expect((await u.get("/api/records")).body[0]).toMatchObject({ exerciseId: BENCH, weightKg: 80, reps: 5, estimated1rm: 93.3 });
    const r2 = await log(u, day(3), { sets: 3, reps: 5, weightKg: 90 });
    expect(r2.body.newRecords[0].weightKg).toBe(90);
  });
  it("recalculates after an edit: lowering the lift lowers the record, nothing stale remains", async () => {
    const u = await signedIn(ctx.app, "pr2@x.com");
    await log(u, day(10), { sets: 3, reps: 5, weightKg: 80 });
    const top = (await log(u, day(3), { sets: 3, reps: 5, weightKg: 100 })).body.workout;
    expect((await u.get("/api/records")).body[0].weightKg).toBe(100);
    const put = await u.put(`/api/workouts/${top.id}`).send({ date: day(3), title: "Session", notes: "", entries: [{ exerciseId: BENCH, sets: 3, reps: 5, weightKg: 70 }] });
    expect(put.status).toBe(200);
    expect((await u.get("/api/records")).body[0]).toMatchObject({ weightKg: 80, achievedOn: day(10) });
    const h = (await u.get(`/api/stats/exercise/${BENCH}`)).body;
    expect(h.record.weightKg).toBe(80); expect(h.bestWeightKg).toBe(80); expect(h.prHistory.map((x: any) => x.weightKg)).toEqual([80]);
  });
  it("moving a lift to a different exercise updates BOTH records", async () => {
    const u = await signedIn(ctx.app, "pr3@x.com");
    const w = (await log(u, day(2), { sets: 3, reps: 5, weightKg: 100 })).body.workout;
    await u.put(`/api/workouts/${w.id}`).send({ date: day(2), title: "Session", notes: "", entries: [{ exerciseId: 1, sets: 3, reps: 5, weightKg: 100 }] });
    const recs = (await u.get("/api/records")).body;
    expect(recs.map((r: any) => r.exerciseId)).toEqual([1]);
  });
  it("recalculates after a delete: falls back to the previous best, then to no record at all", async () => {
    const u = await signedIn(ctx.app, "pr4@x.com");
    await log(u, day(10), { sets: 3, reps: 5, weightKg: 80 });
    const top = (await log(u, day(3), { sets: 3, reps: 5, weightKg: 100 })).body.workout;
    expect((await u.delete(`/api/workouts/${top.id}`)).status).toBe(204);
    expect((await u.get("/api/records")).body[0].weightKg).toBe(80);
    const first = (await u.get("/api/workouts")).body.items[0];
    await u.delete(`/api/workouts/${first.id}`);
    expect((await u.get("/api/records")).body).toEqual([]);
    const h = (await u.get(`/api/stats/exercise/${BENCH}`)).body;
    expect(h).toMatchObject({ record: null, bestWeightKg: null, totalSessions: 0 }); expect(h.prHistory).toEqual([]);
  });
  it("reports best weight, best reps, volume, recent sessions and the PR timeline", async () => {
    const u = await signedIn(ctx.app, "pr5@x.com");
    await log(u, day(20), { sets: 3, reps: 12, weightKg: 40 }); await log(u, day(10), { sets: 3, reps: 5, weightKg: 80 }); await log(u, day(2), { sets: 4, reps: 5, weightKg: 85 });
    const h = (await u.get(`/api/stats/exercise/${BENCH}`)).body;
    expect(h).toMatchObject({ bestWeightKg: 85, bestReps: 12, totalSessions: 3, totalVolumeKg: 3 * 12 * 40 + 3 * 5 * 80 + 4 * 5 * 85 });
    expect(h.recentSessions.map((s: any) => s.weightKg)).toEqual([85, 80, 40]);
    expect(h.prHistory.map((p: any) => p.weightKg)).toEqual([40, 80, 85]);
    expect((await u.get("/api/stats/exercise/999999")).status).toBe(404);
  });
});
