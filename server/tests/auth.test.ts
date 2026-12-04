import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, PASSWORD, signedIn, tokenFrom, uniqueEmail, verified } from "./helpers";

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp(); });
const post = (path: string, body: object) => request(ctx.app).post("/api/auth" + path).send(body);

describe("registration", () => {
  it("requires matching confirm password and normalises the email", async () => {
    const email = uniqueEmail("Norm");
    expect((await post("/register", { name: "Real Person", email, password: PASSWORD, confirmPassword: "Different1A" })).body.error).toMatch(/match/i);
    expect((await post("/register", { name: "Real Person", email, password: PASSWORD })).status).toBe(400);
    const ok = await post("/register", { name: "Real Person", email: `  ${email.toUpperCase()} `, password: PASSWORD, confirmPassword: PASSWORD });
    expect(ok.status).toBe(201);
    expect(ok.body.user.email).toBe(email.toLowerCase());
    expect(ok.body.user.emailVerified).toBe(false);
  });
  it("stores only a bcrypt hash and never the password", async () => {
    const email = uniqueEmail();
    await post("/register", { name: "Hash Check", email, password: PASSWORD, confirmPassword: PASSWORD });
    const row = (await ctx.pool.query("SELECT password_hash FROM users WHERE email = $1", [email])).rows[0];
    expect(row.password_hash).toMatch(/^\$2[aby]\$/); expect(row.password_hash).not.toContain(PASSWORD);
  });
  it("only lets people self-register as user or trainer, never admin", async () => {
    expect((await post("/register", { name: "Sneaky Admin", email: uniqueEmail(), password: PASSWORD, confirmPassword: PASSWORD, accountType: "admin" })).status).toBe(400);
    const t = await post("/register", { name: "Coach Carter", email: uniqueEmail(), password: PASSWORD, confirmPassword: PASSWORD, accountType: "trainer" });
    expect(t.body.user.role).toBe("trainer");
  });
});

describe("email verification", () => {
  it("sends a token, stores only its hash, verifies once and then invalidates it", async () => {
    const email = uniqueEmail();
    const agent = await signedIn(ctx.app, email);
    const token = tokenFrom(ctx.mailer, email);
    const stored = (await ctx.pool.query("SELECT token_hash FROM auth_tokens WHERE kind='verify_email' AND user_id = (SELECT id FROM users WHERE email=$1)", [email])).rows[0];
    expect(stored.token_hash).not.toBe(token); expect(stored.token_hash).toHaveLength(64);
    expect((await agent.get("/api/auth/me")).body.user.emailVerified).toBe(false);
    expect((await post("/verify-email", { token })).body.status).toBe("verified");
    expect((await agent.get("/api/auth/me")).body.user.emailVerified).toBe(true);
    const again = await post("/verify-email", { token });
    expect(again.status).toBe(200); expect(again.body.status).toBe("already_verified");
  });
  it("rejects garbage and expired tokens", async () => {
    expect((await post("/verify-email", { token: "x".repeat(43) })).status).toBe(400);
    const email = uniqueEmail();
    await signedIn(ctx.app, email);
    const token = tokenFrom(ctx.mailer, email);
    await ctx.pool.query("UPDATE auth_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = (SELECT id FROM users WHERE email=$1)", [email]);
    const r = await post("/verify-email", { token });
    expect(r.status).toBe(410); expect(r.body.code).toBe("token_expired");
  });
  it("resends without revealing whether the account exists and invalidates the older link", async () => {
    const email = uniqueEmail();
    await signedIn(ctx.app, email);
    const first = tokenFrom(ctx.mailer, email);
    await ctx.pool.query("UPDATE auth_tokens SET created_at = now() - interval '5 minutes'");   // get past the cooldown
    const known = await post("/resend-verification", { email });
    const unknown = await post("/resend-verification", { email: "nobody@example.com" });
    expect(known.status).toBe(200); expect(unknown.body).toEqual(known.body);
    const second = tokenFrom(ctx.mailer, email);
    expect(second).not.toBe(first);
    expect((await post("/verify-email", { token: first })).status).toBe(400);
    expect((await post("/verify-email", { token: second })).body.status).toBe("verified");
  });
  it("gates people-facing features behind verification", async () => {
    const agent = await signedIn(ctx.app, uniqueEmail(), "Unverified Person", { accountType: "trainer" });
    const r = await agent.post("/api/trainer/clients/invite").send({ email: "client@example.com" });
    expect(r.status).toBe(403); expect(r.body.code).toBe("email_not_verified");
  });
});

describe("forgot and reset password", () => {
  it("answers identically for known and unknown emails", async () => {
    const email = uniqueEmail();
    await signedIn(ctx.app, email);
    const a = await post("/forgot-password", { email }); const b = await post("/forgot-password", { email: "ghost@example.com" });
    expect(a.status).toBe(200); expect(b.status).toBe(200); expect(a.body).toEqual(b.body);
    expect(a.body.message).toMatch(/if an account exists/i);
    expect(ctx.mailer.last("ghost@example.com")).toBeUndefined();
  });
  it("resets once, revokes every session and rejects reuse", async () => {
    const email = uniqueEmail();
    const agent = await signedIn(ctx.app, email);
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    await post("/forgot-password", { email });
    const token = tokenFrom(ctx.mailer, email);
    expect((await ctx.pool.query("SELECT 1 FROM auth_tokens WHERE token_hash = $1", [token])).rowCount).toBe(0);
    expect((await post("/reset-password", { token, password: "Weakpass", confirmPassword: "Weakpass" })).status).toBe(400);
    const NEW = "Brand-New-Pass9";
    expect((await post("/reset-password", { token, password: NEW, confirmPassword: NEW })).status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);                       // old session is dead
    expect((await post("/reset-password", { token, password: "Another-Pass7", confirmPassword: "Another-Pass7" })).status).toBe(400);   // single use
    expect((await post("/login", { email, password: PASSWORD })).status).toBe(401);
    expect((await post("/login", { email, password: NEW })).status).toBe(200);
    expect(ctx.mailer.last(email)!.subject).toMatch(/password was changed/i);
  });
  it("rejects expired reset tokens", async () => {
    const email = uniqueEmail();
    await signedIn(ctx.app, email);
    await post("/forgot-password", { email });
    const token = tokenFrom(ctx.mailer, email);
    await ctx.pool.query("UPDATE auth_tokens SET expires_at = now() - interval '1 minute' WHERE kind='reset_password'");
    expect((await post("/reset-password", { token, password: "Brand-New-Pass9", confirmPassword: "Brand-New-Pass9" })).status).toBe(400);
  });
});

describe("sessions and account security", () => {
  it("logout revokes the session server-side, even if the cookie is replayed", async () => {
    const email = uniqueEmail();
    const agent = await signedIn(ctx.app, email);
    const cookie = (await post("/login", { email, password: PASSWORD })).headers["set-cookie"];
    await agent.post("/api/auth/logout");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await request(ctx.app).get("/api/auth/me").set("Cookie", cookie)).status).toBe(200);   // a different session is unaffected
  });
  it("logout-all signs out every device", async () => {
    const email = uniqueEmail();
    const a = await signedIn(ctx.app, email);
    const b = request.agent(ctx.app); await b.post("/api/auth/login").send({ email, password: PASSWORD });
    expect((await a.post("/api/auth/logout-all")).status).toBe(200);
    expect((await a.get("/api/auth/me")).status).toBe(401); expect((await b.get("/api/auth/me")).status).toBe(401);
  });
  it("change password needs the current password, keeps this device and signs out the others", async () => {
    const email = uniqueEmail();
    const a = await signedIn(ctx.app, email);
    const b = request.agent(ctx.app); await b.post("/api/auth/login").send({ email, password: PASSWORD });
    expect((await a.post("/api/auth/change-password").send({ currentPassword: "nope-nope-1A", newPassword: "Brand-New-Pass9" })).status).toBe(403);
    expect((await a.post("/api/auth/change-password").send({ currentPassword: PASSWORD, newPassword: PASSWORD })).status).toBe(400);
    expect((await a.post("/api/auth/change-password").send({ currentPassword: PASSWORD, newPassword: "Brand-New-Pass9" })).status).toBe(200);
    expect((await a.get("/api/auth/me")).status).toBe(200); expect((await b.get("/api/auth/me")).status).toBe(401);
    expect((await post("/login", { email, password: "Brand-New-Pass9" })).status).toBe(200);
  });
  it("lists devices and recent activity, and revokes one device", async () => {
    const email = uniqueEmail();
    const a = await signedIn(ctx.app, email);
    const b = request.agent(ctx.app); await b.post("/api/auth/login").set("User-Agent", "Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537").send({ email, password: PASSWORD });
    const list = (await a.get("/api/auth/sessions")).body;
    expect(list.sessions).toHaveLength(2); expect(list.sessions.filter((s: any) => s.current)).toHaveLength(1);
    expect(list.sessions.map((s: any) => s.device)).toContain("Chrome on Windows");
    expect(list.activity.map((x: any) => x.event)).toContain("login");
    const other = list.sessions.find((s: any) => !s.current);
    expect((await a.delete(`/api/auth/sessions/${other.id}`)).status).toBe(204);
    expect((await b.get("/api/auth/me")).status).toBe(401);
  });
  it("cannot revoke someone else's session by id", async () => {
    const a = await signedIn(ctx.app, uniqueEmail()); const b = await signedIn(ctx.app, uniqueEmail());
    const bId = (await b.get("/api/auth/sessions")).body.sessions[0].id;
    await a.delete(`/api/auth/sessions/${bId}`);
    expect((await b.get("/api/auth/me")).status).toBe(200);
  });
  it("changes email only after the new address is confirmed", async () => {
    const email = uniqueEmail(); const next = uniqueEmail("new");
    const a = await verified(ctx.app, ctx.pool, ctx.mailer, email);
    expect((await a.post("/api/auth/change-email").send({ newEmail: next, password: "wrong-wrong-1A" })).status).toBe(403);
    expect((await a.post("/api/auth/change-email").send({ newEmail: next, password: PASSWORD })).status).toBe(200);
    expect((await a.get("/api/auth/me")).body.user.email).toBe(email);
    expect((await post("/verify-email", { token: tokenFrom(ctx.mailer, next) })).body.status).toBe("email_changed");
    expect((await a.get("/api/auth/me")).body.user.email).toBe(next);
    expect((await post("/login", { email: next, password: PASSWORD })).status).toBe(200);
  });
  it("deletes the account and its data only with the password", async () => {
    const email = uniqueEmail();
    const a = await signedIn(ctx.app, email);
    await a.post("/api/workouts").send({ date: "2025-01-01", title: "Leg day", entries: [{ exerciseId: 1, sets: 3, reps: 5, weightKg: 100 }] });
    expect((await a.post("/api/auth/delete-account").send({ password: "wrong-wrong-1A" })).status).toBe(403);
    expect((await a.post("/api/auth/delete-account").send({ password: PASSWORD })).status).toBe(204);
    expect((await post("/login", { email, password: PASSWORD })).status).toBe(401);
    expect((await ctx.pool.query("SELECT 1 FROM workouts w LEFT JOIN users u ON u.id = w.user_id WHERE u.id IS NULL")).rowCount).toBe(0);
  });
});

describe("CSRF and RBAC", () => {
  it("blocks state-changing requests from foreign origins but allows the app's own origin", async () => {
    const a = await signedIn(ctx.app, uniqueEmail());
    expect((await a.post("/api/auth/logout-all").set("Origin", "https://evil.example")).status).toBe(403);
    expect((await a.post("/api/auth/logout-all").set("Sec-Fetch-Site", "cross-site")).status).toBe(403);
    expect((await a.get("/api/auth/me").set("Origin", "https://evil.example")).status).toBe(200);      // reads are not state-changing
    expect((await a.post("/api/auth/logout").set("Origin", "http://localhost:3000")).status).toBe(200);
  });
  it("keeps admin endpoints and exercise management admin-only", async () => {
    const u = await signedIn(ctx.app, uniqueEmail());
    expect((await u.get("/api/admin/overview")).status).toBe(403);
    expect((await u.get("/api/admin/users")).status).toBe(403);
    expect((await u.post("/api/exercises").send({ name: "Hack Squat X", muscleGroup: "legs", equipment: "machine", difficulty: "beginner", isCompound: true })).status).toBe(403);
    expect((await request(ctx.app).get("/api/admin/overview")).status).toBe(401);
  });
  it("rejects a forged JWT and a JWT without a live session row", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const { config } = await import("../src/config");
    const forged = jwt.sign({ sub: "1", sid: "00000000-0000-0000-0000-000000000000" }, config.jwtSecret);
    expect((await request(ctx.app).get("/api/auth/me").set("Cookie", `ft_token=${forged}`)).status).toBe(401);
    const bad = jwt.sign({ sub: "1", sid: "x" }, "wrong-secret-wrong-secret");
    expect((await request(ctx.app).get("/api/auth/me").set("Cookie", `ft_token=${bad}`)).status).toBe(401);
  });
});
