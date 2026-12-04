import type { ErrorRequestHandler, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import { AppError } from "../errors";
import { logger } from "../logger";

export const limiter = (max: number, windowMs: number, message: string) =>
  rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: message, code: "rate_limited" } });

export const asyncHandler = (fn: (req: any, res: any) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req, res).catch(next); };

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues[0]?.message ?? "Invalid input.", code: "validation_error", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body is not valid JSON.", code: "bad_json" });
  logger.error({ err, path: req.path }, "unhandled error");
  res.status(500).json({ error: "Something went wrong on the server.", code: "internal_error" });
};
