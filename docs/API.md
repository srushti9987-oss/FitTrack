# API reference

Base path `/api` (the web app reaches it through its own `/api` rewrite). JSON in, JSON out. Interactive docs for the core endpoints: `GET /docs` (OpenAPI file `server/openapi.yaml`; it covers the core subset, **this file is the complete list**). Health: `GET /health` (outside `/api`).

**Auth column:** *public* = no session; *user* = valid session; *verified* = session + verified email; *admin* / *trainer* = that role. Every state-changing request must come from an allowed origin (see CSRF in [AUTH.md](AUTH.md)). Rate limits: all `/api` 600/min/IP; "auth limit" 20/15 min; "mail limit" 5/15 min.

**Errors:** `{ "error": "human readable message", "code": "…" }` with status 400 (validation, malformed JSON), 401 (not logged in / session ended), 403 (role, unverified email or cross-site), 404 (not found *or not yours*), 409 (duplicate), 429 (rate limited), 500 (generic, no internals).

## Authentication

| Method & path | Auth | Notes |
|---|---|---|
| POST `/auth/register` | public, auth limit | name, email, password, confirmPassword, optional accountType (`user`/`trainer`); starts a session |
| POST `/auth/login` | public, auth limit | email + password; sets `ft_token` |
| POST `/auth/logout` | optional | revokes the current session, clears the cookie |
| POST `/auth/logout-all` | user | revokes every session of the user |
| GET `/auth/me`, GET `/me` | user | current user (no sensitive fields) |
| GET `/auth/providers` | public | `{ google, devMail }` |
| GET `/auth/google/start`, `/auth/google/callback` | public, auth limit | Google OIDC redirect flow (only when configured) |
| POST `/auth/verify-email` | public, auth limit | `{ token }` |
| POST `/auth/resend-verification` | optional, mail limit | |
| POST `/auth/forgot-password` | public, mail limit | always the same generic response |
| POST `/auth/reset-password` | public, auth limit | `{ token, password, confirmPassword }`; revokes all sessions |
| POST `/auth/change-password` | user, auth limit | |
| POST `/auth/change-email` | user, mail limit | confirmed through an emailed token |
| POST `/auth/delete-account` | user, auth limit | |
| GET `/auth/sessions`, DELETE `/auth/sessions/:id` | user | list / revoke one's own sessions |

## Profile, exercises, workouts, goals

| Method & path | Auth | Notes |
|---|---|---|
| GET, PUT `/profile` | user | body stats, goal, experience, days/week, equipment; returns BMI/BMR/TDEE/targets |
| GET `/exercises`, GET `/exercises/:id` | user | search, muscle/equipment/difficulty filters, pagination |
| POST, PUT, DELETE `/exercises[/:id]` | admin | catalogue management |
| GET `/workouts` | user | the caller's workouts, paginated |
| POST `/workouts` | user | `{ date, title, notes, durationMin, entries: [{ exerciseId, sets, reps, weightKg }] }`; response includes `newRecords` |
| GET, PUT, PATCH, DELETE `/workouts/:id` | user | 404 if the workout is not the caller's; edits and deletes rebuild PRs |
| GET, POST `/goals`, DELETE `/goals/:id` | user | weight goal per exercise |

## Progress, recommendations

| Method & path | Auth | Notes |
|---|---|---|
| GET `/records` | user | current PR per exercise |
| GET `/stats/summary`, `/stats/weekly`, `/stats/muscles` | user | totals/streak, 8-week volume, 30-day muscle volume (`?today=YYYY-MM-DD`) |
| GET `/stats/progress/:exerciseId` | user | estimated 1RM over time |
| GET `/stats/exercise/:exerciseId` | user | recent sessions, best weight/reps, total volume, PR, PR history; 404 for an unknown exercise |
| GET `/plan` | user | weekly plan with explanations |
| GET `/plan/today` | user | today's session with recommendation, reason, supporting data and last three sessions per exercise |

## Admin

| Method & path | Auth |
|---|---|
| GET `/admin/overview`, GET `/admin/users` | admin |
| PATCH `/admin/users/:id/role` | admin (not on yourself) |

## Trainer / client / messaging (secondary)

| Method & path | Auth |
|---|---|
| POST `/trainer/clients/invite`, `/trainer/clients/:relId/resend` | trainer + verified |
| GET `/trainer/overview`, `/trainer/clients`, `/trainer/clients/:clientId[/workouts\|/nutrition\|/progress\|/plans\|/notes]`; POST/DELETE client notes; DELETE `/trainer/clients/:relId` | trainer (active relationship required, otherwise 404) |
| GET/POST `/trainer/plans`, GET/PUT/DELETE `/trainer/plans/:id`, POST `/trainer/plans/:id/assign` | trainer |
| GET `/invitations/preview` | public |
| GET `/invitations/mine`, POST `/invitations/accept`, POST `/invitations/:relId/decline` | user |
| GET `/client/trainers`, DELETE `/client/trainers/:relId`, GET `/plans/assigned[/:id]`, GET `/plans/days/:dayId` | user |
| GET `/conversations`, POST `/conversations`, POST `/conversations/:id/read`, GET `/messages`, GET `/messages/unread-count` | user |
| POST `/messages` | verified |
| POST `/sessions` | verified trainer; GET `/sessions`, GET/PATCH `/sessions/:id`, GET/PUT `/sessions/:id/notes` | user (participants only) |
| GET `/notifications`, POST `/notifications/read-all`, POST `/notifications/:id/read` | user |

## Development only

`GET /api/dev/outbox` returns captured emails; registered only when the dev mailer is active and `NODE_ENV` is not production, and answers only to loopback addresses.
