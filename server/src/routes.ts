import { Router } from "express";
import { controllers } from "./controllers";
import { authenticate, optionalAuth, requireRole, requireVerified } from "./middleware/auth";
import { communicationRoutes } from "./routes/communication";
import type { Mw } from "./routes/mw";
import { trainerRoutes } from "./routes/trainer";
import type { Services } from "./services";
import type { RequestHandler } from "express";

export interface Limiters { auth: RequestHandler; mail: RequestHandler; }

export function buildRouter(svc: Services, limits: Limiters): Router {
  const c = controllers(svc);
  const r = Router();
  const user = authenticate(svc.pool);
  const admin = requireRole("admin");

  r.get("/me", user, c.auth.me);
  r.post("/auth/register", limits.auth, c.auth.register);
  r.post("/auth/login", limits.auth, c.auth.login);
  r.post("/auth/logout", optionalAuth(svc.pool), c.auth.logout);
  r.post("/auth/logout-all", user, c.auth.logoutAll);
  r.get("/auth/me", user, c.auth.me);
  r.get("/auth/providers", c.auth.providers);
  r.get("/auth/google/start", limits.auth, c.auth.googleStart);
  r.get("/auth/google/callback", limits.auth, c.auth.googleCallback);
  r.post("/auth/verify-email", limits.auth, c.auth.verifyEmail);
  r.post("/auth/resend-verification", limits.mail, optionalAuth(svc.pool), c.auth.resendVerification);
  r.post("/auth/forgot-password", limits.mail, c.auth.forgotPassword);
  r.post("/auth/reset-password", limits.auth, c.auth.resetPassword);
  r.post("/auth/change-password", limits.auth, user, c.auth.changePassword);
  r.post("/auth/change-email", limits.mail, user, c.auth.changeEmail);
  r.post("/auth/delete-account", limits.auth, user, c.auth.deleteAccount);
  r.get("/auth/sessions", user, c.auth.sessions);
  r.delete("/auth/sessions/:id", user, c.auth.revokeSession);

  r.get("/profile", user, c.profile.get);
  r.put("/profile", user, c.profile.update);

  r.get("/exercises", user, c.exercises.list);
  r.get("/exercises/:id", user, c.exercises.get);
  r.post("/exercises", user, admin, c.exercises.create);
  r.put("/exercises/:id", user, admin, c.exercises.update);
  r.delete("/exercises/:id", user, admin, c.exercises.remove);

  r.get("/workouts", user, c.workouts.list);
  r.post("/workouts", user, c.workouts.create);
  r.get("/workouts/:id", user, c.workouts.get);
  r.put("/workouts/:id", user, c.workouts.update);
  r.patch("/workouts/:id", user, c.workouts.update);
  r.delete("/workouts/:id", user, c.workouts.remove);

  r.get("/goals", user, c.goals.list);
  r.post("/goals", user, c.goals.set);
  r.delete("/goals/:id", user, c.goals.remove);

  r.get("/records", user, c.stats.records);
  r.get("/stats/summary", user, c.stats.summary);
  r.get("/stats/weekly", user, c.stats.weekly);
  r.get("/stats/muscles", user, c.stats.muscles);
  r.get("/stats/progress/:exerciseId", user, c.stats.progress);
  r.get("/plan", user, c.plan.generate);
  r.get("/plan/today", user, c.plan.today);
  r.get("/stats/exercise/:exerciseId", user, c.stats.exercise);

  r.get("/admin/overview", user, admin, c.admin.overview);
  r.get("/admin/users", user, admin, c.admin.users);
  r.patch("/admin/users/:id/role", user, admin, c.admin.setRole);

  // Feature modules (each owns its paths, controllers, services and repositories).
  const mw: Mw = { user, verified: requireVerifiedChain(user), role: requireRole };
  r.use(trainerRoutes(svc, mw));
  r.use(communicationRoutes(svc, mw));
  return r;
}

/** `verified` = authenticate first, then require a verified email. */
function requireVerifiedChain(user: RequestHandler): RequestHandler {
  return (req, res, next) => user(req, res, (err?: unknown) => (err ? next(err) : requireVerified(req, res, next)));
}
