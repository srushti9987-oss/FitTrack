import { Router } from "express";
import { trainerControllers } from "../controllers/trainer";
import type { Services } from "../services";
import { trainerService } from "../services/trainer";
import type { Mw } from "./mw";

/** Trainer/client platform. Trainer routes require role=trainer; every client-data route additionally proves an ACTIVE relationship in the service. */
export function trainerRoutes(svc: Services, mw: Mw): Router {
  const r = Router();
  const c = trainerControllers(svc, trainerService(svc.pool, svc));
  const trainer = [mw.user, mw.role("trainer")];
  const verifiedTrainer = [mw.verified, mw.role("trainer")];

  r.post("/trainer/clients/invite", ...verifiedTrainer, c.invite);
  r.get("/trainer/overview", ...trainer, c.overview);
  r.get("/trainer/clients", ...trainer, c.list);
  r.post("/trainer/clients/:relId/resend", ...verifiedTrainer, c.resend);
  r.delete("/trainer/clients/:relId", ...trainer, c.revoke);
  r.get("/trainer/clients/:clientId", ...trainer, c.client);
  r.get("/trainer/clients/:clientId/workouts", ...trainer, c.workouts);
  r.get("/trainer/clients/:clientId/nutrition", ...trainer, c.nutrition);
  r.get("/trainer/clients/:clientId/progress", ...trainer, c.progress);
  r.get("/trainer/clients/:clientId/plans", ...trainer, c.clientPlans);
  r.get("/trainer/clients/:clientId/notes", ...trainer, c.notes);
  r.post("/trainer/clients/:clientId/notes", ...trainer, c.addNote);
  r.delete("/trainer/clients/:clientId/notes/:noteId", ...trainer, c.deleteNote);
  r.get("/trainer/plans", ...trainer, c.listPlans);
  r.post("/trainer/plans", ...trainer, c.createPlan);
  r.get("/trainer/plans/:id", ...trainer, c.getPlan);
  r.put("/trainer/plans/:id", ...trainer, c.updatePlan);
  r.delete("/trainer/plans/:id", ...trainer, c.archivePlan);
  r.post("/trainer/plans/:id/assign", ...trainer, c.assign);

  r.get("/invitations/preview", c.preview);
  r.get("/invitations/mine", mw.user, c.mine);
  r.post("/invitations/accept", mw.user, c.accept);
  r.post("/invitations/:relId/decline", mw.user, c.decline);
  r.get("/client/trainers", mw.user, c.myTrainers);
  r.delete("/client/trainers/:relId", mw.user, c.leave);
  r.get("/plans/assigned", mw.user, c.assignedPlans);
  r.get("/plans/assigned/:id", mw.user, c.assignedPlan);
  r.get("/plans/days/:dayId", mw.user, c.planDay);
  return r;
}
