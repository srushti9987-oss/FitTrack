import crypto from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey, type KeyLike } from "jose";
import { config } from "../config";

export interface GoogleIdentity { sub: string; email: string; emailVerified: boolean; name: string; nonce: string; }
/** Seam so tests can stand in for Google without any network access. */
export interface GoogleClient {
  enabled: boolean;
  authUrl(p: { state: string; nonce: string; challenge: string }): string;
  /** Exchanges the one-time code (server-to-server) and returns the VALIDATED identity. Throws on any invalid response. */
  exchange(code: string, verifier: string, nonce: string): Promise<GoogleIdentity>;
}

const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

/** Pure claim checks, exported for tests. The id_token arrives straight from Google's token endpoint over TLS (OIDC Core 3.1.3.7), never from the browser. */
export function validateClaims(c: Record<string, unknown>, clientId: string, nonce: string, now = Date.now()): GoogleIdentity {
  if (!ISSUERS.has(String(c.iss))) throw new Error("bad issuer");
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(clientId)) throw new Error("bad audience");
  if (typeof c.exp !== "number" || c.exp * 1000 <= now) throw new Error("expired");
  if (typeof c.nonce !== "string" || c.nonce !== nonce) throw new Error("bad nonce");
  if (typeof c.sub !== "string" || !c.sub) throw new Error("missing subject");
  if (typeof c.email !== "string" || !c.email.includes("@")) throw new Error("missing email");
  return { sub: c.sub, email: c.email.trim().toLowerCase(), emailVerified: c.email_verified === true || c.email_verified === "true", name: typeof c.name === "string" ? c.name : "", nonce: c.nonce };
}

const JWKS_URL = new URL("https://www.googleapis.com/oauth2/v3/certs");
/** Google's published signing keys; jose caches them and refetches when a new key id appears. */
let remoteKeys: JWTVerifyGetKey | undefined;
const googleKeys: JWTVerifyGetKey = (h, t) => (remoteKeys ??= createRemoteJWKSet(JWKS_URL, { timeoutDuration: 5000 }))(h, t);

/**
 * Verifies the id_token SIGNATURE (RS256, against Google's JWKS) plus issuer, audience and expiry via jose,
 * then runs the claim checks (nonce, email, email_verified). Anything unsigned, mis-signed or mismatched throws.
 * `keys` is injectable so tests can sign with their own key pair.
 */
export async function verifyIdToken(idToken: string, clientId: string, nonce: string, keys: JWTVerifyGetKey | KeyLike | Uint8Array = googleKeys, now = new Date()): Promise<GoogleIdentity> {
  const opts = { algorithms: ["RS256"], issuer: [...ISSUERS], audience: clientId, currentDate: now };
  const { payload } = await jwtVerify(idToken, keys as JWTVerifyGetKey, opts);
  return validateClaims(payload as Record<string, unknown>, clientId, nonce, now.getTime());
}

export const realGoogleClient = (): GoogleClient => {
  const g = config.google;
  return {
    enabled: !!(g.clientId && g.clientSecret),
    authUrl: ({ state, nonce, challenge }) => `${AUTH}?${new URLSearchParams({
      client_id: g.clientId, redirect_uri: g.redirectUri, response_type: "code", scope: "openid email profile",
      state, nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
    })}`,
    async exchange(code, verifier, nonce) {
      const res = await fetch(TOKEN, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: g.redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
      });
      if (!res.ok) throw new Error(`token endpoint ${res.status}`);
      const idToken = ((await res.json()) as { id_token?: string }).id_token;
      if (!idToken) throw new Error("no id_token");
      return verifyIdToken(idToken, g.clientId, nonce);
    },
  };
};

export const pkce = () => {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
};
