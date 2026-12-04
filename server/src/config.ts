import "dotenv/config";

const isProd = process.env.NODE_ENV === "production";
const list = (v: string | undefined, d: string) => (v ?? d).split(",").map((s) => s.trim()).filter(Boolean);

export const config = {
  env: process.env.NODE_ENV ?? "development",
  isProd,
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  /** Secure cookies default ON in production; set COOKIE_SECURE=false only for plain-HTTP setups such as docker-compose on localhost. */
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : isProd,
  /** Number of reverse proxies in front of the API (1 = Render/Railway only; 2 = Vercel rewrite -> Render). Controls req.ip, which rate limiting uses. */
  trustProxy: Number(process.env.TRUST_PROXY ?? 1),
  adminEmail: process.env.ADMIN_EMAIL ?? "",
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  bcryptRounds: process.env.NODE_ENV === "test" ? 4 : 12,
  /** Browser origin(s) allowed to call state-changing endpoints (CSRF defence) and used to build emailed links. */
  webOrigin: list(process.env.WEB_ORIGIN, "http://localhost:3000"),
  sessionDays: 7,
  tokenTtlMin: { verify_email: 60 * 24, reset_password: 60, change_email: 60 * 24 } as Record<string, number>,
  email: {
    /** "dev" keeps mail in memory (readable at GET /api/dev/outbox, never in production). "smtp" sends real mail. */
    transport: process.env.EMAIL_TRANSPORT ?? (isProd ? "smtp" : "dev"),
    from: process.env.EMAIL_FROM ?? "FitTrack <no-reply@fittrack.local>",
    smtpHost: process.env.SMTP_HOST ?? "",
    smtpPort: Number(process.env.SMTP_PORT ?? 587),
    smtpUser: process.env.SMTP_USER ?? "",
    smtpPass: process.env.SMTP_PASS ?? "",
  },
  /** Google sign-in is offered only when all three are set. Values come from the environment; nothing is hardcoded. */
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    /** Must match an "Authorized redirect URI" in the Google Cloud console. Defaults to the web origin so the cookie stays same-origin. */
    redirectUri: process.env.GOOGLE_REDIRECT_URI ?? `${list(process.env.WEB_ORIGIN, "http://localhost:3000")[0]}/api/auth/google/callback`,
  },
  videoProvider: process.env.VIDEO_PROVIDER ?? "jitsi",
};

export function assertConfig(): void {
  if (!config.databaseUrl) throw new Error("DATABASE_URL is required");
  if (config.jwtSecret.length < (isProd ? 32 : 16)) throw new Error(`JWT_SECRET must be at least ${isProd ? 32 : 16} characters`);
  if (config.email.transport === "smtp" && !config.email.smtpHost) throw new Error("EMAIL_TRANSPORT=smtp requires SMTP_HOST (and usually SMTP_USER/SMTP_PASS). Use EMAIL_TRANSPORT=dev for local development.");
  if (isProd && config.email.transport === "dev") throw new Error("EMAIL_TRANSPORT=dev is not allowed in production.");
}
