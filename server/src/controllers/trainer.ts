import { asyncHandler as h } from "../middleware/security";
import * as v from "../validation/trainer";
import type { TrainerService } from "../services/trainer";
import { usersRepo } from "../repositories/users";
import type { Services } from "../services";

export const trainerControllers = (svc: Services, t: TrainerService) => {
  const me = async (req: any) => ({ id: req.user.id as number, name: (await usersRepo.findById(svc.pool, req.user.id)).name as string });
  return {
    invite: h(async (req, res) => { const b = v.inviteSchema.parse(req.body); res.status(201).json(await t.invite(await me(req), b.email)); }),
    resend: h(async (req, res) => { await t.resend(await me(req), v.relParam.parse(req.params).relId); res.json({ ok: true }); }),
    revoke: h(async (req, res) => { await t.revoke(req.user.id, v.relParam.parse(req.params).relId); res.status(204).end(); }),
    list: h(async (req, res) => res.json({ items: await t.listClients(req.user.id, v.clientListQuery.parse(req.query)) })),
    overview: h(async (req, res) => res.json(await t.overview(req.user.id, v.todayQuery.parse(req.query).today))),
    client: h(async (req, res) => res.json(await t.client(req.user.id, v.clientParam.parse(req.params).clientId))),
    workouts: h(async (req, res) => { const q = v.pagingQuery.parse(req.query); res.json(await t.clientWorkouts(req.user.id, v.clientParam.parse(req.params).clientId, q.page, q.limit)); }),
    nutrition: h(async (req, res) => res.json(await t.clientNutrition(req.user.id, v.clientParam.parse(req.params).clientId, v.todayQuery.parse(req.query).today))),
    progress: h(async (req, res) => res.json(await t.clientProgress(req.user.id, v.clientParam.parse(req.params).clientId))),
    notes: h(async (req, res) => res.json(await t.notes(req.user.id, v.clientParam.parse(req.params).clientId))),
    addNote: h(async (req, res) => res.status(201).json(await t.addNote(req.user.id, v.clientParam.parse(req.params).clientId, v.noteSchema.parse(req.body).body))),
    deleteNote: h(async (req, res) => { const p = v.clientNoteParam.parse(req.params); await t.deleteNote(req.user.id, p.clientId, p.noteId); res.status(204).end(); }),
    clientPlans: h(async (req, res) => res.json(await t.clientPlans(req.user.id, v.clientParam.parse(req.params).clientId, v.todayQuery.parse(req.query).today))),
    listPlans: h(async (req, res) => res.json(await t.listTemplates(req.user.id))),
    getPlan: h(async (req, res) => res.json(await t.getTemplate(req.user.id, v.planParam.parse(req.params).id))),
    createPlan: h(async (req, res) => res.status(201).json(await t.createTemplate(req.user.id, v.planSchema.parse(req.body)))),
    updatePlan: h(async (req, res) => res.json(await t.updateTemplate(req.user.id, v.planParam.parse(req.params).id, v.planSchema.parse(req.body)))),
    archivePlan: h(async (req, res) => { await t.archivePlan(req.user.id, v.planParam.parse(req.params).id); res.status(204).end(); }),
    assign: h(async (req, res) => res.status(201).json(await t.assign(await me(req), v.planParam.parse(req.params).id, v.assignSchema.parse(req.body).clientId))),
    // client-side
    preview: h(async (req, res) => res.json(await t.invitationPreview(v.tokenQuery.parse(req.query).token))),
    mine: h(async (req, res) => res.json(await t.myInvitations(req.user.id))),
    accept: h(async (req, res) => res.json(await t.accept(req.user.id, v.acceptSchema.parse(req.body)))),
    decline: h(async (req, res) => { await t.decline(req.user.id, v.relParam.parse(req.params).relId); res.status(204).end(); }),
    myTrainers: h(async (req, res) => res.json(await t.myTrainers(req.user.id))),
    leave: h(async (req, res) => { await t.leaveTrainer(req.user.id, v.relParam.parse(req.params).relId); res.status(204).end(); }),
    assignedPlans: h(async (req, res) => res.json(await t.assignedPlans(req.user.id, v.todayQuery.parse(req.query).today))),
    assignedPlan: h(async (req, res) => res.json(await t.assignedPlan(req.user.id, v.planParam.parse(req.params).id, v.todayQuery.parse(req.query).today))),
    planDay: h(async (req, res) => res.json(await t.planDay(req.user.id, v.dayParam.parse(req.params).dayId))),
  };
};
