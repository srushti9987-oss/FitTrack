# FitTrack architecture

## System

```mermaid
flowchart LR
  B[Browser] -->|HTTPS, HttpOnly cookie| W[Next.js web<br/>React + Tailwind]
  W -->|/api/* rewrite, same origin| A[Express API<br/>TypeScript]
  A -->|SQL via pg| D[(PostgreSQL)]
  A -->|SMTP| M[Mail server]
  A -. optional OIDC .-> G[Google]
  A -. /health .-> H[Platform health check]
```

The browser only talks to the Next.js origin. `web/next.config.mjs` rewrites `/api/*` to `API_URL` (read at build time), so the session cookie is first-party and no CORS configuration is needed. Next also sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. `web/src/middleware.ts` redirects cookie-less visits to protected pages to `/login`; the API still verifies the session on every request.

## API layers (`server/src`)

```mermaid
flowchart TD
  R[routes.ts + routes/*<br/>middleware: auth, roles, rate limits] --> C[controllers<br/>parse input with Zod, shape HTTP]
  C --> S[services<br/>business rules, transactions]
  S --> P[repositories<br/>SQL only]
  S --> DOM[domain<br/>pure functions: 1RM, progression, plan, health metrics]
  P --> DB[(PostgreSQL)]
```

| Folder | Responsibility |
|---|---|
| `routes.ts`, `routes/` | Endpoint table, which middleware guards which route |
| `controllers/` | Validate request with `schemas.ts`, call a service, return JSON |
| `services/` | `auth`, `oauth`/`google`, `workouts`, `plan`, `stats`, plus trainer, messaging, notifier, entitlements |
| `repositories/` | The only place that contains SQL (parameterised) |
| `domain/` | `records.ts` (1RM, PRs), `progression.ts` + `recommendation.ts` (engine), `health.ts` |
| `middleware/` | `auth` (session + role), `csrf`, `security` (rate limiter, error handler) |
| `mail/` | `DevMailer` (in-memory) and `SmtpMailer` (nodemailer) behind one interface |
| `migrations/` | Forward-only `.sql` files run in order on start |

Cross-cutting: Zod validation, a central error handler (Zod → 400, domain errors → their status, anything else → a generic 500 with no internals), pino JSON logs without headers or query strings, `/health`, OpenAPI at `/docs`.

## Request lifecycle (authenticated)

1. `csrfGuard` (state-changing methods): Origin must be in `WEB_ORIGIN`, or `Sec-Fetch-Site` must not be `cross-site`.
2. Global limiter (600/min/IP), then a stricter limiter on auth routes (20/15 min) and email routes (5/15 min).
3. `authenticate`: verify the JWT in `ft_token`, load the `sessions` row (must exist, unrevoked, unexpired, same user), load the user (role and verification are read fresh), attach `req.user`.
4. Optional `requireRole` / `requireVerified`.
5. Controller → service → repository; every user-owned query includes `user_id`.

## Frontend (`web/src`)

- `app/(auth)` login, register, forgot/reset password, verify email; `app/(app)` dashboard, today, workouts, plan, progress, goals, exercises, profile, admin, trainer pages, messages.
- `components/` shared primitives (`ui.tsx`), the shell/navigation, auth form components.
- `lib/` `api.ts` (fetch wrapper with human-readable errors), `auth.tsx` (current user context), `validation.ts` (same rules as the server, for instant feedback only), `nav.ts` (what each role sees).

## Key design decisions

- **Cookie sessions over localStorage tokens:** HttpOnly cookies cannot be read by injected scripts. The cost is CSRF exposure, handled with SameSite=Lax plus the Origin check.
- **Server-side session rows:** a JWT alone cannot be revoked; the `sessions` table makes logout, password reset and "log out everywhere" immediate.
- **PRs derived from sets:** rebuilt inside the same transaction as every workout write, so they cannot go stale.
- **Pure domain layer:** the recommendation engine has no I/O, so it is unit-tested directly and is deterministic.
- **Raw SQL, no ORM:** small schema, full control, easy to read in an interview.

## Test architecture

`tests/helpers.ts` builds an app per test file with an isolated schema, using pg-mem by default or real PostgreSQL when `TEST_DATABASE_URL` is set. Requests go through Supertest against the real Express app, so middleware, validation, SQL and constraints are all exercised.
