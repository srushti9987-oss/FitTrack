import { Router } from "express";
import { communicationControllers } from "../controllers/communication";
import type { Services } from "../services";
import { messagingService } from "../services/messaging";
import { notificationsApiService } from "../services/notificationsApi";
import { sessionService } from "../services/trainerSessions";
import type { Mw } from "./mw";

/** Messaging, online sessions (+ private notes) and in-app notifications. Participation is checked in the services (404 for outsiders). */
export function communicationRoutes(svc: Services, mw: Mw): Router {
  const r = Router();
  const sessions = sessionService(svc.pool, svc);
  const c = communicationControllers(svc, messagingService(svc.pool, svc), sessions, notificationsApiService(svc.pool, sessions.ensureReminders));

  r.get("/conversations", mw.user, c.conversations);
  r.post("/conversations", mw.user, c.openConversation);
  r.post("/conversations/:id/read", mw.user, c.read);
  r.get("/messages/unread-count", mw.user, c.unread);
  r.get("/messages", mw.user, c.messages);
  r.post("/messages", mw.verified, c.send);

  r.post("/sessions", mw.verified, mw.role("trainer"), c.createSession);
  r.get("/sessions", mw.user, c.listSessions);
  r.get("/sessions/:id", mw.user, c.getSession);
  r.patch("/sessions/:id", mw.user, c.patchSession);
  r.get("/sessions/:id/notes", mw.user, c.getNotes);
  r.put("/sessions/:id/notes", mw.user, c.putNotes);

  r.get("/notifications", mw.user, c.notifications);
  r.post("/notifications/read-all", mw.user, c.notificationsReadAll);
  r.post("/notifications/:id/read", mw.user, c.notificationRead);
  return r;
}
