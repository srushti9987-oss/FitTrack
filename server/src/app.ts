import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";
import type { Db } from "./db";
import type { GoogleClient } from "./services/google";
import { createMailer, DevMailer, type Mailer } from "./mail/mailer";
import { csrfGuard } from "./middleware/csrf";
import { config } from "./config";
import { logger } from "./logger";
import { errorHandler, limiter } from "./middleware/security";
import { buildRouter } from "./routes";
import { makeServices } from "./services";

/** What request logs may contain: never headers (session cookie, Authorization) or query strings (OAuth code/state). */
export const logSerializers = {
  req: (r: { id?: unknown; method?: string; url?: string }) => ({ id: r.id, method: r.method, url: String(r.url).split("?")[0] }),
  res: (r: { statusCode?: number }) => ({ statusCode: r.statusCode }),
};

/** Rate-limit overrides exist only for automated e2e runs and are ignored in production. */
const devLimit = (name: string, fallback: number) => (!config.isProd && Number(process.env[name]) > 0 ? Number(process.env[name]) : fallback);
export interface AppOptions { authLimitMax?: number; mailLimitMax?: number; apiLimitMax?: number; mailer?: Mailer; google?: GoogleClient; }

export function createApp(pool: Db, opts: AppOptions = {}) {
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.use(helmet({ contentSecurityPolicy: false }));
  // Log method, path and status only: never headers (session cookie, Authorization) or query strings (OAuth code/state).
  app.use(pinoHttp({ logger, serializers: logSerializers, genReqId: (req) => String(req.headers["x-request-id"] ?? crypto.randomUUID()), autoLogging: { ignore: (req) => req.url === "/health" } }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/health", async (_req, res) => {
    try { await pool.query("SELECT 1"); res.json({ status: "ok", uptime: Math.round(process.uptime()) }); }
    catch { res.status(503).json({ status: "unhealthy" }); }
  });

  const specPath = path.join(__dirname, "..", "openapi.yaml");
  if (fs.existsSync(specPath)) app.use("/docs", swaggerUi.serve, swaggerUi.setup(YAML.parse(fs.readFileSync(specPath, "utf8"))));

  const mailer = opts.mailer ?? createMailer();
  app.use("/api", csrfGuard);
  app.use("/api", limiter(opts.apiLimitMax ?? 600, 60_000, "Too many requests. Slow down."));
  app.use("/api", buildRouter(makeServices(pool, mailer, opts.google), {
    auth: limiter(opts.authLimitMax ?? devLimit("E2E_AUTH_LIMIT", 20), 15 * 60_000, "Too many attempts. Try again in 15 minutes."),
    mail: limiter(opts.mailLimitMax ?? devLimit("E2E_MAIL_LIMIT", 5), 15 * 60_000, "Too many email requests. Try again in 15 minutes."),
  }));
  // Local development only: lets you click verification/reset links without an SMTP account.
  if (mailer instanceof DevMailer && !config.isProd) app.get("/api/dev/outbox", (req, res) => !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip ?? "") ? res.status(404).end() : res.json({ emails: (mailer as DevMailer).outbox.slice(-20) }));
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found.", code: "not_found" }));
  app.use(errorHandler);
  return app;
}
