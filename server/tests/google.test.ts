import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import type { GoogleClient, GoogleIdentity } from "../src/services/google";
import { generateKeyPair, SignJWT } from "jose";
import { validateClaims, verifyIdToken } from "../src/services/google";
import { safeNext } from "../src/services/oauth";
import { buildTestApp, PASSWORD, signedIn, uniqueEmail } from "./helpers";

// Stand-in for Google: codes map to identities, nonce is enforced exactly like the real client does.
const identities = new Map<string, Omit<GoogleIdentity, "nonce">>();
const fake: GoogleClient = {
  enabled: true,
  authUrl: ({ state, nonce, challenge }) => `https://accounts.google.test/auth?${new URLSearchParams({ state, nonce, code_challenge: challenge })}`,
  async exchange(code, _v, nonce) { const i = identities.get(code); if (!i) throw new Error("invalid_grant"); return { ...i, nonce }; },
};

let ctx: Awaited<ReturnType<typeof buildTestApp>>;
beforeAll(async () => { ctx = await buildTestApp({ google: fake }); });

async function begin(next?: string) {
  const agent = request.agent(ctx.app);
  const res = await agent.get("/api/auth/google/start" + (next ? `?next=${encodeURIComponent(next)}` : ""));
  const url = new URL(res.headers.location);
  return { agent, res, state: url.searchParams.get("state")! };
}

describe("Google sign-in", () => {
  it("reports availability and redirects to Google with state, nonce and PKCE", async () => {
    expect((await request(ctx.app).get("/api/auth/providers")).body).toMatchObject({ google: true });
    const { res } = await begin();
    expect(res.status).toBe(302);
    const u = new URL(res.headers.location);
    expect(u.host).toBe("accounts.google.test");
    expect(u.searchParams.get("nonce")).toBeTruthy(); expect(u.searchParams.get("code_challenge")).toBeTruthy();
    const c = String(res.headers["set-cookie"]);
    expect(c).toMatch(/ft_oauth=/); expect(c).toMatch(/HttpOnly/i);
  });

  it("creates a verified user and a normal session, without exposing secrets", async () => {
    const email = uniqueEmail("g"); identities.set("c1", { sub: "sub-1", email, emailVerified: true, name: "Gita Rao" });
    const { agent, state } = await begin("/workouts");
    const cb = await agent.get(`/api/auth/google/callback?code=c1&state=${state}`);
    expect(cb.status).toBe(302); expect(cb.headers.location).toMatch(/\/workouts$/);
    const me = await agent.get("/api/auth/me"); expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email, name: "Gita Rao", role: "user", emailVerified: true });
    expect(JSON.stringify(me.body)).not.toMatch(/hash|password/i);
    expect((await agent.get("/api/workouts")).status).toBe(200); // same authorization as a password user
    expect((await agent.get("/api/admin/users")).status).toBe(403);
    // identity row persisted
    expect((await ctx.pool.query("SELECT provider, provider_user_id FROM oauth_identities WHERE email = $1", [email])).rows).toEqual([{ provider: "google", provider_user_id: "sub-1" }]);
  });

  it("links to an existing password account instead of creating a duplicate", async () => {
    const email = uniqueEmail("link"); await signedIn(ctx.app, email, "Existing Person");
    identities.set("c2", { sub: "sub-2", email, emailVerified: true, name: "Different Name" });
    const { agent, state } = await begin();
    expect((await agent.get(`/api/auth/google/callback?code=c2&state=${state}`)).status).toBe(302);
    expect((await ctx.pool.query("SELECT COUNT(*) AS n FROM users WHERE email = $1", [email])).rows[0].n).toBe(1);
    expect((await agent.get("/api/auth/me")).body.user.name).toBe("Existing Person");
    // the original password still works, and a second Google login reuses the identity
    expect((await request(ctx.app).post("/api/auth/login").send({ email, password: PASSWORD })).status).toBe(200);
    const again = await begin(); await again.agent.get(`/api/auth/google/callback?code=c2&state=${again.state}`);
    expect((await ctx.pool.query("SELECT COUNT(*) AS n FROM oauth_identities WHERE provider_user_id = 'sub-2'")).rows[0].n).toBe(1);
  });

  it("rejects a tampered state, a missing cookie, an unknown code and unverified emails", async () => {
    const email = uniqueEmail("bad"); identities.set("c3", { sub: "sub-3", email, emailVerified: true, name: "X Y" });
    const a = await begin();
    expect(a.res.status).toBe(302);
    const bad = await a.agent.get("/api/auth/google/callback?code=c3&state=wrong");
    expect(bad.headers.location).toMatch(/error=google_failed/); expect((await a.agent.get("/api/auth/me")).status).toBe(401);
    const noCookie = await request(ctx.app).get(`/api/auth/google/callback?code=c3&state=${a.state}`);
    expect(noCookie.headers.location).toMatch(/error=google_failed/);
    const b = await begin();
    expect((await b.agent.get(`/api/auth/google/callback?code=nope&state=${b.state}`)).headers.location).toMatch(/error=google_failed/);
    identities.set("c4", { sub: "sub-4", email: uniqueEmail("unv"), emailVerified: false, name: "U V" });
    const c = await begin();
    expect((await c.agent.get(`/api/auth/google/callback?code=c4&state=${c.state}`)).headers.location).toMatch(/error=google_unverified/);
    expect((await ctx.pool.query("SELECT COUNT(*) AS n FROM users WHERE email = $1", [email])).rows[0].n).toBe(0);
  });

  it("handles the user cancelling at Google", async () => {
    const { agent } = await begin();
    const r = await agent.get("/api/auth/google/callback?error=access_denied");
    expect(r.headers.location).toMatch(/\/login\?error=google_cancelled$/); expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("is unavailable (and says so) when credentials are not configured", async () => {
    const off = await buildTestApp({ google: { ...fake, enabled: false } });
    expect((await request(off.app).get("/api/auth/providers")).body).toMatchObject({ google: false });
    expect((await request(off.app).get("/api/auth/google/start")).headers.location).toMatch(/error=google_unavailable/);
  });
});

describe("Google claim validation", () => {
  const ok = { iss: "https://accounts.google.com", aud: "cid", exp: Math.floor(Date.now() / 1000) + 600, nonce: "n1", sub: "s", email: "A@B.com", email_verified: true, name: "N" };
  it("accepts a correct token and normalises email", () => expect(validateClaims(ok, "cid", "n1")).toMatchObject({ email: "a@b.com", emailVerified: true }));
  it.each([["issuer", { iss: "https://evil.example" }], ["audience", { aud: "other" }], ["expiry", { exp: 1 }], ["nonce", { nonce: "zzz" }], ["subject", { sub: "" }], ["email", { email: undefined }]])("rejects bad %s", (_n, patch) =>
    expect(() => validateClaims({ ...ok, ...patch }, "cid", "n1")).toThrow());
});

describe("post-login redirect safety", () => {
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", undefined, 42])("falls back for %s", (v) => expect(safeNext(v)).toBe("/dashboard"));
  it("keeps same-site paths", () => expect(safeNext("/invite?token=abc")).toBe("/invite?token=abc"));
});

describe("Google id_token signature verification", () => {
  const CID = "client-123", NONCE = "nonce-abc";
  const base = () => ({ email: "Sig@Example.com", email_verified: true, name: "Sig Nature", nonce: NONCE });
  let pair: Awaited<ReturnType<typeof generateKeyPair>>, other: Awaited<ReturnType<typeof generateKeyPair>>;
  beforeAll(async () => { pair = await generateKeyPair("RS256"); other = await generateKeyPair("RS256"); });
  const sign = (key: any, o: { iss?: string; aud?: string; exp?: string | number; claims?: Record<string, unknown>; alg?: string } = {}) =>
    new SignJWT({ ...base(), ...o.claims }).setProtectedHeader({ alg: o.alg ?? "RS256", kid: "k1" }).setSubject("sub-sig")
      .setIssuer(o.iss ?? "https://accounts.google.com").setAudience(o.aud ?? CID).setIssuedAt().setExpirationTime(o.exp ?? "10m").sign(key);

  it("accepts a token signed by the trusted key and normalises the email", async () => {
    expect(await verifyIdToken(await sign(pair.privateKey), CID, NONCE, pair.publicKey)).toMatchObject({ sub: "sub-sig", email: "sig@example.com", emailVerified: true });
  });
  it("accepts the bare accounts.google.com issuer form", async () =>
    expect((await verifyIdToken(await sign(pair.privateKey, { iss: "accounts.google.com" }), CID, NONCE, pair.publicKey)).sub).toBe("sub-sig"));
  it("rejects a token signed by a different key", async () =>
    await expect(verifyIdToken(await sign(other.privateKey), CID, NONCE, pair.publicKey)).rejects.toThrow());
  it("rejects a tampered payload", async () => {
    const [h, , sig] = (await sign(pair.privateKey)).split("."); const forged = Buffer.from(JSON.stringify({ ...base(), sub: "attacker", iss: "https://accounts.google.com", aud: CID, exp: 9999999999 })).toString("base64url");
    await expect(verifyIdToken(`${h}.${forged}.${sig}`, CID, NONCE, pair.publicKey)).rejects.toThrow();
  });
  it("rejects unsigned (alg none) tokens", async () => {
    const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const t = `${b({ alg: "none" })}.${b({ ...base(), sub: "x", iss: "https://accounts.google.com", aud: CID, exp: 9999999999 })}.`;
    await expect(verifyIdToken(t, CID, NONCE, pair.publicKey)).rejects.toThrow();
  });
  it("rejects a wrong audience", async () => await expect(verifyIdToken(await sign(pair.privateKey, { aud: "someone-else" }), CID, NONCE, pair.publicKey)).rejects.toThrow());
  it("rejects a wrong issuer", async () => await expect(verifyIdToken(await sign(pair.privateKey, { iss: "https://evil.example" }), CID, NONCE, pair.publicKey)).rejects.toThrow());
  it("rejects an expired token", async () => await expect(verifyIdToken(await sign(pair.privateKey, { exp: Math.floor(Date.now() / 1000) - 120 }), CID, NONCE, pair.publicKey)).rejects.toThrow());
  it("rejects a wrong nonce", async () => await expect(verifyIdToken(await sign(pair.privateKey), CID, "different", pair.publicKey)).rejects.toThrow());
  it("verifies but reports an unverified email so the flow can refuse it", async () =>
    expect((await verifyIdToken(await sign(pair.privateKey, { claims: { email_verified: false } }), CID, NONCE, pair.publicKey)).emailVerified).toBe(false));
});
