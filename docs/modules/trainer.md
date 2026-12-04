# Trainer/client module

Roles: `users.role` = user | trainer | admin. **Client is derived**: a user with an ACTIVE `trainer_clients` row. `GET /api/auth/me` returns `isClient`.
All client-data access goes through `relations.assertActive(trainerId, clientId)` → **404** (not 403) when not connected. Revoked = immediate loss of access.

| Method & path | Auth | Notes |
|---|---|---|
| POST /trainer/clients/invite {email,note?} | verified trainer | 409 duplicate, 402 plan limit, 400 self-invite. Emails a link; only SHA-256 of the token is stored; token never returned |
| POST /trainer/clients/:relId/resend | verified trainer | 60 s cooldown (429) |
| DELETE /trainer/clients/:relId | trainer | revoke pending/active |
| GET /trainer/clients?status&q&attention&today | trainer | adherence + needs-attention per client |
| GET /trainer/overview | trainer | totals, attention list, upcoming sessions, recent activity, avg adherence |
| GET /trainer/clients/:clientId[/workouts\|/nutrition\|/progress\|/plans\|/notes] | trainer + ACTIVE relation | |
| POST/DELETE /trainer/clients/:clientId/notes[/:noteId] | same | notes private to trainer |
| GET/POST /trainer/plans, GET/PUT/DELETE /trainer/plans/:id | trainer (owner) | templates; PUT replaces days; DELETE archives |
| POST /trainer/plans/:id/assign {clientId} | trainer + relation | copies template (snapshot); notifies client |
| GET /invitations/preview?token | public | trainer name + masked email only |
| GET /invitations/mine | user | pending invites for the user's *verified* email |
| POST /invitations/accept {token\|relId} | user | verified email must equal invited email |
| POST /invitations/:relId/decline | user | |
| GET /client/trainers, DELETE /client/trainers/:relId | user | client can leave |
| GET /plans/assigned[/:id], GET /plans/days/:dayId | user | client-scoped; dayId feeds workout prefill |
| POST/PUT /workouts … `planDayId` | user | must belong to a plan assigned to the caller; powers completion tracking |

Rules: workout adherence = workouts in last 14 days ÷ (days/week × 2), capped at 100. Nutrition adherence = share of *logged* days in last 7 whose calories are within 80–115 % of target; `null` when no target/logs. Attention reasons: no workout ≥7 days, never logged after 7 days, <40 % adherence after 14 active days, nutrition logging stopped ≥5 days (only for clients who log). Pure logic: `server/src/domain/trainer.ts`.
Tests: `tests/trainer.test.ts` (12), `tests/trainer-domain.test.ts` (8).
