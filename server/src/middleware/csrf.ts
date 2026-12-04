import type { RequestHandler } from "express";
import { config } from "../config";
import { forbidden } from "../errors";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence for cookie auth, layered on SameSite=Lax:
 * state-changing requests from a browser must come from an allowed origin.
 * Requests with no Origin header (curl, server-to-server, tests) carry no ambient browser cookies, so they pass.
 */
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (SAFE.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !config.webOrigin.includes(String(origin))) return next(forbidden("Cross-site request blocked."));
  if (!origin && req.headers["sec-fetch-site"] === "cross-site") return next(forbidden("Cross-site request blocked."));
  next();
};
