import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, PASSWORD, tokenFrom, uniqueEmail } from "./helpers";

let c: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { c = await buildTestApp(); });
const count = async (t: string) => Number((await c.pool.query(`SELECT COUNT(*) AS n FROM ${t}`)).rows[0].n);
const reg = (b: Record<string, unknown>) => request(c.app).post("/api/auth/register").send(b);
const good = () => ({ name: "Asha Verma", email: uniqueEmail("v"), password: PASSWORD, confirmPassword: PASSWORD });

describe("server is the final authority on registration", () => {
  it.each([
    ["missing name", { name: undefined }],
    ["one-letter name", { name: "A" }],
    ["digits-only name", { name: "12345" }],
    ["missing email", { email: undefined }],
    ["invalid email", { email: "not-an-email" }],
    ["email without tld", { email: "a@b" }],
    ["email with double dots", { email: "a..b@example.com" }],
    ["missing password", { password: undefined, confirmPassword: undefined }],
    ["missing confirm", { confirmPassword: undefined }],
    ["short password", { password: "Ab1", confirmPassword: "Ab1" }],
    ["no uppercase", { password: "lowercase123", confirmPassword: "lowercase123" }],
    ["no digit", { password: "NoDigitsHere", confirmPassword: "NoDigitsHere" }],
    ["mismatch", { confirmPassword: "Different-Pass1" }],
    ["admin role escalation", { accountType: "admin" }],
    ["object instead of string", { email: { $ne: "x" } }],
  ])("rejects %s with 400 and creates nothing", async (_n, patch) => {
    const users = await count("users"), sessions = await count("sessions");
    const res = await reg({ ...good(), ...patch });
    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe("string");
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect([await count("users"), await count("sessions")]).toEqual([users, sessions]);
  });

  it("rejects a completely empty body with 400 and creates nothing", async () => {
    const users = await count("users");
    const res = await reg({});
    expect(res.status).toBe(400); expect(res.headers["set-cookie"]).toBeUndefined(); expect(await count("users")).toBe(users);
  });

  it("rejects malformed JSON with a friendly 400", async () => {
    const res = await request(c.app).post("/api/auth/register").set("content-type", "application/json").send("{bad");
    expect(res.status).toBe(400); expect(res.body.code).toBe("bad_json");
  });

  it("registers validly, sets an HttpOnly SameSite cookie and leaks no secrets", async () => {
    const b = good(); const res = await reg(b);
    expect(res.status).toBe(201);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/ft_token=/); expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/hash|\$2[aby]\$|token/i);
    const row = (await c.pool.query("SELECT password_hash FROM users WHERE email = $1", [b.email])).rows[0];
    expect(row.password_hash).not.toBe(PASSWORD); expect(row.password_hash).toMatch(/^\$2[aby]\$/);
  });

  it("answers a duplicate email with a human message, not a database error", async () => {
    const b = good(); await reg(b);
    const dup = await reg({ ...b, email: b.email.toUpperCase() });
    expect(dup.status).toBe(409); expect(dup.body.error).toBe("An account with this email already exists.");
    expect(JSON.stringify(dup.body)).not.toMatch(/23505|duplicate key|constraint/i);
  });
});

describe("login accepts only valid credentials", () => {
  it.each([
    ["malformed email", { email: "nope", password: PASSWORD }, 400],
    ["missing email", { password: PASSWORD }, 400],
    ["empty password", { email: "a@b.com", password: "" }, 400],
    ["missing password", { email: "a@b.com" }, 400],
    ["non-string password", { email: "a@b.com", password: { x: 1 } }, 400],
    ["unknown account", { email: "ghost@example.com", password: PASSWORD }, 401],
  ])("%s -> %i, no session, no cookie", async (_n, body, status) => {
    const sessions = await count("sessions");
    const res = await request(c.app).post("/api/auth/login").send(body);
    expect(res.status).toBe(status); expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await count("sessions")).toBe(sessions);
  });

  it("wrong password gives the same message as an unknown email", async () => {
    const b = good(); await reg(b);
    const wrong = await request(c.app).post("/api/auth/login").send({ email: b.email, password: "Wrong-Pass-123" });
    const ghost = await request(c.app).post("/api/auth/login").send({ email: "ghost@example.com", password: "Wrong-Pass-123" });
    expect(wrong.status).toBe(401); expect(wrong.body.error).toBe(ghost.body.error);
  });

  it("protects authenticated routes", async () => {
    for (const p of ["/api/auth/me", "/api/workouts", "/api/auth/sessions"]) expect((await request(c.app).get(p)).status).toBe(401);
  });
});

describe("password reset validation and full round trip", () => {
  it("rejects invalid emails, weak passwords and mismatches server-side, then resets and allows the new password", async () => {
    const b = good(); await reg(b);
    expect((await request(c.app).post("/api/auth/forgot-password").send({ email: "nope" })).status).toBe(400);
    expect((await request(c.app).post("/api/auth/forgot-password").send({ email: b.email })).status).toBe(200);
    const token = tokenFrom(c.mailer, b.email);
    const reset = (password: string, confirmPassword = password) => request(c.app).post("/api/auth/reset-password").send({ token, password, confirmPassword });
    expect((await reset("weak")).status).toBe(400);
    expect((await reset("New-Password9", "New-Password8")).status).toBe(400);
    // a rejected attempt must not burn the token
    expect((await reset("New-Password9")).status).toBe(200);
    expect((await reset("New-Password9")).status).toBe(400);
    expect((await request(c.app).post("/api/auth/login").send({ email: b.email, password: b.password })).status).toBe(401);
    expect((await request(c.app).post("/api/auth/login").send({ email: b.email, password: "New-Password9" })).status).toBe(200);
    // token stored hashed only
    expect((await c.pool.query("SELECT token_hash FROM auth_tokens WHERE token_hash = $1", [token])).rows).toHaveLength(0);
  });
});
