import { asyncHandler as h } from "../middleware/security";
import { usersRepo } from "../repositories/users";
import type { Services } from "../services";
import type { messagingService } from "../services/messaging";
import type { notificationsApiService } from "../services/notificationsApi";
import type { sessionService } from "../services/trainerSessions";
import * as v from "../validation/communication";

export const communicationControllers = (svc: Services, m: ReturnType<typeof messagingService>, s: ReturnType<typeof sessionService>, n: ReturnType<typeof notificationsApiService>) => {
  const me = async (req: any) => ({ id: req.user.id as number, name: (await usersRepo.findById(svc.pool, req.user.id)).name as string });
  return {
    conversations: h(async (req, res) => res.json(await m.list(req.user.id, v.conversationQuery.parse(req.query).q))),
    openConversation: h(async (req, res) => res.json(await m.open(req.user.id, v.openConversation.parse(req.body).withUserId))),
    messages: h(async (req, res) => { const q = v.messagesQuery.parse(req.query); res.json(await m.messages(req.user.id, q.conversationId, q.before, q.limit)); }),
    send: h(async (req, res) => { const b = v.sendMessage.parse(req.body); res.status(201).json(await m.send(req.user.id, b.conversationId, b.body)); }),
    read: h(async (req, res) => { await m.markRead(req.user.id, v.idParam.parse(req.params).id); res.json({ ok: true }); }),
    unread: h(async (req, res) => res.json(await m.unreadCount(req.user.id))),
    createSession: h(async (req, res) => res.status(201).json(await s.create(await me(req), v.createSession.parse(req.body)))),
    listSessions: h(async (req, res) => res.json(await s.list(req.user.id, v.sessionsQuery.parse(req.query)))),
    getSession: h(async (req, res) => res.json(await s.get(req.user.id, v.idParam.parse(req.params).id))),
    patchSession: h(async (req, res) => res.json(await s.update(await me(req), v.idParam.parse(req.params).id, v.patchSession.parse(req.body)))),
    getNotes: h(async (req, res) => res.json(await s.notes(req.user.id, v.idParam.parse(req.params).id))),
    putNotes: h(async (req, res) => res.json(await s.saveNotes(req.user.id, v.idParam.parse(req.params).id, v.notesSchema.parse(req.body)))),
    notifications: h(async (req, res) => res.json(await n.list(req.user.id, v.notificationsQuery.parse(req.query).unread === "1"))),
    notificationRead: h(async (req, res) => { await n.read(req.user.id, v.idParam.parse(req.params).id); res.json({ ok: true }); }),
    notificationsReadAll: h(async (req, res) => { await n.readAll(req.user.id); res.json({ ok: true }); }),
  };
};
