import { authControllers } from "./auth";
import { asyncHandler as h } from "../middleware/security";
import * as s from "../schemas";
import type { Services } from "../services";

export const controllers = (svc: Services) => ({
  auth: authControllers(svc),
  profile: {
    get: h(async (req, res) => res.json(await svc.profile.get(req.user.id))),
    update: h(async (req, res) => res.json(await svc.profile.update(req.user.id, s.profileSchema.parse(req.body) as any))),
  },
  exercises: {
    list: h(async (req, res) => res.json(await svc.exercises.list(s.exerciseQuery.parse(req.query)))),
    get: h(async (req, res) => res.json(await svc.exercises.get(s.idParam.parse(req.params).id))),
    create: h(async (req, res) => res.status(201).json(await svc.exercises.create(s.exerciseSchema.parse(req.body)))),
    update: h(async (req, res) => res.json(await svc.exercises.update(s.idParam.parse(req.params).id, s.exerciseSchema.parse(req.body)))),
    remove: h(async (req, res) => { await svc.exercises.remove(s.idParam.parse(req.params).id); res.status(204).end(); }),
  },
  workouts: {
    list: h(async (req, res) => res.json(await svc.workouts.list(req.user.id, s.workoutQuery.parse(req.query)))),
    get: h(async (req, res) => res.json(await svc.workouts.get(req.user.id, s.idParam.parse(req.params).id))),
    create: h(async (req, res) => res.status(201).json(await svc.workouts.create(req.user.id, normalise(s.workoutSchema.parse(req.body))))),
    update: h(async (req, res) => res.json(await svc.workouts.update(req.user.id, s.idParam.parse(req.params).id, normalise(s.workoutSchema.parse(req.body))))),
    remove: h(async (req, res) => { await svc.workouts.remove(req.user.id, s.idParam.parse(req.params).id); res.status(204).end(); }),
  },
  goals: {
    list: h(async (req, res) => res.json(await svc.goals.list(req.user.id))),
    set: h(async (req, res) => { const b = s.goalSchema.parse(req.body); res.status(201).json({ id: await svc.goals.set(req.user.id, b.exerciseId, b.targetKg) }); }),
    remove: h(async (req, res) => { await svc.goals.remove(req.user.id, s.idParam.parse(req.params).id); res.status(204).end(); }),
  },
  stats: {
    summary: h(async (req, res) => res.json(await svc.stats.summary(req.user.id, s.todayQuery.parse(req.query).today))),
    weekly: h(async (req, res) => res.json(await svc.stats.weekly(req.user.id, s.todayQuery.parse(req.query).today))),
    muscles: h(async (req, res) => res.json(await svc.stats.muscles(req.user.id, s.todayQuery.parse(req.query).today))),
    exercise: h(async (req, res) => res.json(await svc.stats.exerciseSummary(req.user.id, s.idParam.parse({ id: req.params.exerciseId }).id))),
    progress: h(async (req, res) => res.json(await svc.stats.progress(req.user.id, s.idParam.parse({ id: req.params.exerciseId }).id))),
    records: h(async (req, res) => res.json(await svc.records(req.user.id))),
  },
  plan: {
    today: h(async (req, res) => res.json(await svc.plan.today(req.user.id, s.todayQuery.parse(req.query).today))),
    generate: h(async (req, res) => res.json(await svc.plan.generate(req.user.id, s.todayQuery.parse(req.query).today))) },
  admin: {
    overview: h(async (_req, res) => res.json(await svc.admin.overview())),
    users: h(async (req, res) => { const q = s.pageQuery.parse(req.query); res.json(await svc.admin.users(q.page, q.limit)); }),
    setRole: h(async (req, res) => { await svc.admin.setRole(req.user.id, s.idParam.parse(req.params).id, s.roleSchema.parse(req.body).role); res.json({ ok: true }); }),
  },
});

function normalise(w: ReturnType<typeof s.workoutSchema.parse>) { return { ...w, durationMin: w.durationMin ?? null }; }
