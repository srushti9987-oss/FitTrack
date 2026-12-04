import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { canJoin } from "../src/domain/sessionWindow";
import { buildTestApp, signedIn, tokenFrom, uniqueEmail, verified } from "./helpers";

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp(); });
const uid = async (email: string) => (await ctx.pool.query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id as number;
/** Trainer + client with an ACTIVE relationship inserted directly (does not depend on the invite flow). */
async function pair() {
  const te = uniqueEmail("t"), ce = uniqueEmail("c");
  const t = await verified(ctx.app, ctx.pool, ctx.mailer, te, "Coach Carter", { accountType: "trainer" });
  const c = await verified(ctx.app, ctx.pool, ctx.mailer, ce, "Client Person");
  const [tid, cid] = [await uid(te), await uid(ce)];
  await ctx.pool.query("INSERT INTO trainer_clients (trainer_id, client_id, invite_email, status, accepted_at) VALUES ($1,$2,$3,'ACTIVE', now())", [tid, cid, ce]);
  return { t, c, tid, cid, ce };
}
const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const sessionBody = (clientId: number, extra = {}) => ({ clientId, title: "Form check", startsAt: inMin(24 * 60), durationMin: 45, agenda: "Squat depth", ...extra });
const notif = async (userId: number, type?: string) => (await ctx.pool.query(`SELECT * FROM notifications WHERE user_id = $1 ${type ? "AND type = '" + type + "'" : ""} ORDER BY id`, [userId])).rows;

describe("messaging", () => {
  it("opens a conversation only between connected people, and is idempotent", async () => {
    const p = await pair(); const stranger = await verified(ctx.app, ctx.pool, ctx.mailer, uniqueEmail());
    const a = await p.t.post("/api/conversations").send({ withUserId: p.cid }); const b = await p.c.post("/api/conversations").send({ withUserId: p.tid });
    expect(a.status).toBe(200); expect(b.body.id).toBe(a.body.id);
    expect((await stranger.post("/api/conversations").send({ withUserId: p.cid })).status).toBe(404);
    expect((await p.t.post("/api/conversations").send({ withUserId: 999999 })).status).toBe(404);
    expect((await p.t.post("/api/conversations").send({ withUserId: "x" })).status).toBe(400);
  });
  it("sends, paginates and tracks unread counts; read clears them", async () => {
    const p = await pair();
    const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    for (let i = 1; i <= 5; i++) expect((await p.t.post("/api/messages").send({ conversationId: id, body: `msg ${i}` })).status).toBe(201);
    expect((await p.c.get("/api/messages/unread-count")).body.count).toBe(5);
    expect((await p.t.get("/api/messages/unread-count")).body.count).toBe(0);
    const list = (await p.c.get("/api/conversations")).body.items[0];
    expect(list.unreadCount).toBe(5); expect(list.lastMessage.body).toBe("msg 5"); expect(list.lastMessage.mine).toBe(false); expect(list.other.name).toBe("Coach Carter");
    const page1 = (await p.c.get(`/api/messages?conversationId=${id}&limit=3`)).body.items;
    expect(page1.map((m: any) => m.body)).toEqual(["msg 3", "msg 4", "msg 5"]);
    const page2 = (await p.c.get(`/api/messages?conversationId=${id}&limit=3&before=${page1[0].id}`)).body.items;
    expect(page2.map((m: any) => m.body)).toEqual(["msg 1", "msg 2"]);
    expect((await p.c.post(`/api/conversations/${id}/read`)).status).toBe(200);
    expect((await p.c.get("/api/messages/unread-count")).body.count).toBe(0);
    expect((await p.t.get(`/api/messages?conversationId=${id}`)).body.items.every((m: any) => m.read)).toBe(true);
  });
  it("searches only within my conversations", async () => {
    const p = await pair(); const p2 = await pair();
    const a = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body.id; const b = (await p2.t.post("/api/conversations").send({ withUserId: p2.cid })).body.id;
    await p.t.post("/api/messages").send({ conversationId: a, body: "bring a kettlebell" }); await p2.t.post("/api/messages").send({ conversationId: b, body: "kettlebell day" });
    expect((await p.c.get("/api/conversations?q=kettle")).body.items.map((x: any) => x.id)).toEqual([a]);
    expect((await p.c.get("/api/conversations?q=carter")).body.items).toHaveLength(1);
    expect((await p.c.get("/api/conversations?q=zzzz")).body.items).toHaveLength(0);
  });
  it("hides conversations from outsiders: read, send and mark-read all 404", async () => {
    const p = await pair(); const out = await verified(ctx.app, ctx.pool, ctx.mailer, uniqueEmail()); const p2 = await pair();
    const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    await p.t.post("/api/messages").send({ conversationId: id, body: "secret plan" });
    for (const agent of [out, p2.t, p2.c]) {
      expect((await agent.get(`/api/messages?conversationId=${id}`)).status).toBe(404);
      expect((await agent.post("/api/messages").send({ conversationId: id, body: "hi" })).status).toBe(404);
      expect((await agent.post(`/api/conversations/${id}/read`)).status).toBe(404);
      expect(JSON.stringify((await agent.get("/api/conversations")).body)).not.toContain("secret plan");
    }
    expect((await request(ctx.app).get(`/api/messages?conversationId=${id}`)).status).toBe(401);
    expect((await p.c.get("/api/messages/unread-count")).body.count).toBe(1);
  });
  it("validates bodies, stores markup verbatim, requires verification", async () => {
    const p = await pair(); const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    expect((await p.t.post("/api/messages").send({ conversationId: id, body: "   " })).status).toBe(400);
    expect((await p.t.post("/api/messages").send({ conversationId: id, body: "x".repeat(2001) })).status).toBe(400);
    expect((await p.t.post("/api/messages").send({ conversationId: id, body: "x".repeat(2000) })).status).toBe(201);
    const xss = "<img src=x onerror=alert(1)>";
    expect((await p.t.post("/api/messages").send({ conversationId: id, body: xss })).body.body).toBe(xss);
    const unv = await signedIn(ctx.app, uniqueEmail());
    expect((await unv.post("/api/messages").send({ conversationId: id, body: "hi" })).body.code).toBe("email_not_verified");
  });
  it("burst of messages = one unread notification; a new one appears after it is read", async () => {
    const p = await pair(); const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    for (let i = 0; i < 3; i++) await p.t.post("/api/messages").send({ conversationId: id, body: `hi ${i}` });
    expect((await notif(p.cid, "message")).filter((n) => !n.read_at)).toHaveLength(1);
    expect((await notif(p.cid, "message"))).toHaveLength(1);
    await p.c.post(`/api/conversations/${id}/read`);
    expect((await notif(p.cid, "message"))[0].read_at).not.toBeNull();
    await p.t.post("/api/messages").send({ conversationId: id, body: "again" });
    const n = await notif(p.cid, "message"); expect(n).toHaveLength(1); expect(n[0].read_at).toBeNull(); expect(n[0].body).toBe("again");
  });
  it("becomes read-only after revocation but history stays readable", async () => {
    const p = await pair(); const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    await p.t.post("/api/messages").send({ conversationId: id, body: "before" });
    await ctx.pool.query("UPDATE trainer_clients SET status = 'REVOKED', revoked_at = now() WHERE trainer_id = $1", [p.tid]);
    const r = await p.c.post("/api/messages").send({ conversationId: id, body: "after" });
    expect(r.status).toBe(403); expect(r.body.code).toBe("relationship_ended");
    const h = (await p.c.get(`/api/messages?conversationId=${id}`)).body;
    expect(h.items).toHaveLength(1); expect(h.canSend).toBe(false);
    expect((await p.c.get("/api/conversations")).body.items[0].canSend).toBe(false);
  });
});

describe("sessions", () => {
  it("canJoin window (pure)", () => {
    const start = new Date("2025-01-01T10:00:00Z"); const s = { status: "SCHEDULED", startsAt: start, durationMin: 60 };
    expect(canJoin(s, new Date("2025-01-01T09:49:00Z"))).toBe(false); expect(canJoin(s, new Date("2025-01-01T09:50:00Z"))).toBe(true);
    expect(canJoin(s, new Date("2025-01-01T11:00:00Z"))).toBe(true); expect(canJoin(s, new Date("2025-01-01T11:01:00Z"))).toBe(false);
    expect(canJoin({ ...s, status: "CANCELLED" }, new Date("2025-01-01T10:30:00Z"))).toBe(false);
  });
  it("trainer schedules a session; client is notified and sees it only while upcoming", async () => {
    const p = await pair();
    const r = await p.t.post("/api/sessions").send(sessionBody(p.cid));
    expect(r.status).toBe(201); expect(r.body.joinUrl).toMatch(/^https:\/\/meet\.jit\.si\/FitTrack-/); expect(r.body.status).toBe("SCHEDULED");
    expect((await notif(p.cid, "session_scheduled"))).toHaveLength(1);
    const cl = (await p.c.get("/api/sessions?scope=upcoming")).body.items;
    expect(cl).toHaveLength(1); expect(cl[0].joinUrl).toBeNull(); expect(cl[0].canJoin).toBe(false);   // far in the future: link hidden from the client
    expect((await p.t.get("/api/sessions")).body.items[0].joinUrl).toBeTruthy();
    expect((await p.c.get("/api/sessions?scope=past")).body.items).toHaveLength(0);
  });
  it("shows the link to the client inside the join window", async () => {
    const p = await pair(); const s = (await p.t.post("/api/sessions").send(sessionBody(p.cid, { startsAt: inMin(5) }))).body;
    const seen = (await p.c.get(`/api/sessions/${s.id}`)).body;
    expect(seen.canJoin).toBe(true); expect(seen.joinUrl).toBe(s.joinUrl);
  });
  it("validates input and authorization on create", async () => {
    const p = await pair(); const outsider = await trainerNoClients();
    expect((await p.t.post("/api/sessions").send(sessionBody(p.cid, { startsAt: inMin(-30) }))).status).toBe(400);
    expect((await p.t.post("/api/sessions").send(sessionBody(p.cid, { durationMin: 5 }))).status).toBe(400);
    expect((await p.t.post("/api/sessions").send(sessionBody(p.cid, { title: "" }))).status).toBe(400);
    expect((await p.t.post("/api/sessions").send(sessionBody(p.cid, { startsAt: "tomorrow" }))).status).toBe(400);
    expect((await p.t.post("/api/sessions").send(sessionBody(p.cid, { joinUrl: "http://zoom.example/j/1" }))).status).toBe(400);
    const custom = await p.t.post("/api/sessions").send(sessionBody(p.cid, { joinUrl: "https://zoom.us/j/123" }));
    expect(custom.status).toBe(201); expect(custom.body.videoProvider).toBe("custom");
    expect((await outsider.post("/api/sessions").send(sessionBody(p.cid))).status).toBe(404);     // not their client
    expect((await p.c.post("/api/sessions").send(sessionBody(p.tid))).status).toBe(403);          // clients cannot schedule
  });
  it("reschedule and cancel notify the client; only the owning trainer may change; completed/cancelled are final", async () => {
    const p = await pair(); const other = await pair();
    const s = (await p.t.post("/api/sessions").send(sessionBody(p.cid))).body;
    expect((await p.c.patch(`/api/sessions/${s.id}`).send({ status: "CANCELLED" })).status).toBe(403);
    expect((await other.t.patch(`/api/sessions/${s.id}`).send({ status: "CANCELLED" })).status).toBe(404);
    expect((await other.c.get(`/api/sessions/${s.id}`)).status).toBe(404);
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({})).status).toBe(400);
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({ startsAt: inMin(-5) })).status).toBe(400);
    const moved = await p.t.patch(`/api/sessions/${s.id}`).send({ startsAt: inMin(48 * 60), title: "Form check v2" });
    expect(moved.body.title).toBe("Form check v2"); expect((await notif(p.cid, "session_rescheduled"))).toHaveLength(1);
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({ status: "COMPLETED" })).status).toBe(400);   // not started yet
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({ status: "CANCELLED" })).body.status).toBe("CANCELLED");
    expect((await notif(p.cid, "session_cancelled"))).toHaveLength(1);
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({ title: "again" })).status).toBe(409);
    expect((await p.c.get("/api/sessions?scope=upcoming")).body.items).toHaveLength(0);
    const past = (await p.c.get("/api/sessions?scope=past")).body.items; expect(past).toHaveLength(1); expect(past[0].canJoin).toBe(false);
  });
  it("completes a started session into history", async () => {
    const p = await pair(); const s = (await p.t.post("/api/sessions").send(sessionBody(p.cid))).body;
    await ctx.pool.query("UPDATE trainer_sessions SET starts_at = now() - interval '2 hours' WHERE id = $1", [s.id]);
    expect((await p.t.patch(`/api/sessions/${s.id}`).send({ status: "COMPLETED" })).body.status).toBe("COMPLETED");
    expect((await p.t.get("/api/sessions?scope=past")).body.items[0].id).toBe(s.id);
    expect((await p.t.get(`/api/sessions?scope=all&clientId=${p.cid}`)).body.items).toHaveLength(1);
  });
  it("session notes are private to the owning trainer", async () => {
    const p = await pair(); const other = await pair(); const s = (await p.t.post("/api/sessions").send(sessionBody(p.cid))).body;
    expect((await p.t.get(`/api/sessions/${s.id}/notes`)).body.discussion).toBe("");
    const put = await p.t.put(`/api/sessions/${s.id}/notes`).send({ discussion: "Knee pain on lunges", exercises: "Squat", observations: "", followUp: "Check ROM", nextFocus: "Hinge" });
    expect(put.status).toBe(200); expect(put.body.followUp).toBe("Check ROM");
    expect((await p.t.put(`/api/sessions/${s.id}/notes`).send({ discussion: "v2" })).body.discussion).toBe("v2");
    for (const [agent, method] of [[p.c, "get"], [p.c, "put"], [other.t, "get"], [other.t, "put"]] as const) expect((await (agent as any)[method](`/api/sessions/${s.id}/notes`).send({ discussion: "x" })).status).toBe(404);
    for (const path of [`/api/sessions/${s.id}`, "/api/sessions?scope=all", "/api/notifications"]) expect(JSON.stringify((await p.c.get(path)).body)).not.toContain("Knee pain");
  });
  it("creates a reminder once for sessions starting within the hour", async () => {
    const p = await pair(); await p.t.post("/api/sessions").send(sessionBody(p.cid, { startsAt: inMin(30) }));
    await p.c.get("/api/sessions"); await p.c.get("/api/notifications"); await p.t.get("/api/sessions");
    expect((await notif(p.cid, "session_reminder"))).toHaveLength(1); expect((await notif(p.tid, "session_reminder"))).toHaveLength(1);
  });
});

async function trainerNoClients() { return verified(ctx.app, ctx.pool, ctx.mailer, uniqueEmail("nt"), "Lonely Coach", { accountType: "trainer" }); }

describe("notifications", () => {
  it("lists, counts, marks read and isolates users", async () => {
    const p = await pair(); const { id } = (await p.t.post("/api/conversations").send({ withUserId: p.cid })).body;
    await p.t.post("/api/messages").send({ conversationId: id, body: "hello" }); await p.t.post("/api/sessions").send(sessionBody(p.cid));
    const all = (await p.c.get("/api/notifications")).body;
    expect(all.unreadCount).toBe(2); expect(all.items.map((n: any) => n.type).sort()).toEqual(["message", "session_scheduled"]);
    expect(all.items[0]).toMatchObject({ read: false }); expect((await p.c.get("/api/notifications?unread=1")).body.items).toHaveLength(2);
    expect((await p.t.get("/api/notifications")).body.items).toHaveLength(0);
    const nid = all.items[0].id;
    expect((await p.t.post(`/api/notifications/${nid}/read`)).status).toBe(404);            // someone else's
    expect((await p.c.get("/api/notifications")).body.unreadCount).toBe(2);
    expect((await p.c.post(`/api/notifications/${nid}/read`)).status).toBe(200);
    expect((await p.c.get("/api/notifications")).body.unreadCount).toBe(1);
    expect((await p.c.get("/api/notifications?unread=1")).body.items).toHaveLength(1);
    expect((await p.c.post("/api/notifications/read-all")).status).toBe(200);
    expect((await p.c.get("/api/notifications")).body.unreadCount).toBe(0);
    expect((await request(ctx.app).get("/api/notifications")).status).toBe(401);
  });
  it("notifies the client when a plan is assigned (trainer module integration)", async () => {
    const p = await pair();
    const tpl = await p.t.post("/api/trainer/plans").send({ name: "Starter", days: [{ name: "A", exercises: [{ exerciseId: 1, sets: 3, reps: 10 }] }] });
    expect((await p.t.post(`/api/trainer/plans/${tpl.body.id}/assign`).send({ clientId: p.cid })).status).toBe(201);
    const n = (await p.c.get("/api/notifications")).body.items; expect(n[0].type).toBe("plan_assigned"); expect(n[0].link).toMatch(/^\/plans\/\d+$/);
  });
});
void tokenFrom;
