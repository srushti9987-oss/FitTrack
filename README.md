# FitTrack

**An adaptive strength-training tracker.** Log workouts, and FitTrack tells you what to lift next, with the reason and the numbers behind it.

Most workout apps are logbooks: they store what you did and leave the decision to you. FitTrack uses what you actually logged (weight, reps, sets, how long since you last trained, how many sessions you missed) to recommend your next load with a plain-language explanation. The logic is deterministic and testable; no model decides your weights.

> **Live demo:** not deployed yet. Add the Vercel URL here after the first deploy ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
> **Run it locally in ~5 minutes with demo data:** see [Try it with demo data](#try-it-with-demo-data).

## Preview

| Today's workout (recommendation + data behind it) | Progress and PRs |
|---|---|
| ![Today's workout](docs/screenshots/04b-todays-workout-with-history.png) | ![Progress](docs/screenshots/05-progress-prs.png) |
| **Client dashboard** | **Trainer: client profile and assigned plan** |
| ![Dashboard](docs/screenshots/03-client-dashboard.png) | ![Client profile](docs/screenshots/10-client-profile.png) |

More in [docs/screenshots](docs/screenshots). All screenshots are from the running app with the demo seed data.

## Main features

- **Accounts:** email + password registration, login, logout, "log out everywhere", email verification, forgot/reset password, optional Google sign-in.
- **Workouts:** create, edit, delete and browse history; one entry per exercise (sets × reps × weight); 32 seeded exercises.
- **Today's Workout:** the next session in your weekly split, each exercise with a recommended weight, target reps, sets, your last three sessions, the reason, and inline logging.
- **Adaptive recommendations:** progression, hold, reduce, restart-after-a-break, with explanations built from your stored data. See [docs/RECOMMENDATION-ENGINE.md](docs/RECOMMENDATION-ENGINE.md).
- **Progress and PRs:** estimated 1RM (Epley), best weight/reps, volume, PR history, weekly volume and muscle-group charts. PRs are recalculated from your sets on every create, edit and delete.
- **Profile and goals:** body stats, BMI/BMR/TDEE and calorie/macro targets, per-exercise weight goals.
- **Admin:** user list, role changes, platform overview.

- **Trainer ↔ client:** trainers invite clients by email; clients accept or decline; trainers see each connected client's profile, workouts and progress, assign plan templates, and leave notes; clients see assigned plans. Every client-data route proves an ACTIVE relationship server-side (ID tampering returns 403/404).

Also present but **not the focus of this version**: direct messaging and notifications. Session scheduling exists in the API only (no UI). See [Known limitations](#known-limitations).

## Tech stack

| Layer | Technology |
|---|---|
| Web | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS (hand-written components) |
| API | Node 20, Express 4, TypeScript, Zod validation, pino logging, helmet |
| Database | PostgreSQL 14+ (raw SQL via `pg`, forward-only SQL migrations) |
| Auth | bcrypt, JWT in an HttpOnly cookie backed by a revocable `sessions` table; Google OIDC via `jose` |
| Tests | Vitest + Supertest; in-memory Postgres (pg-mem) by default, real Postgres via `TEST_DATABASE_URL` |
| Ops | Dockerfiles + docker-compose, GitHub Actions CI, OpenAPI at `/docs`, `/health` |

## Architecture

```
Browser ──► Next.js (web)  ── /api/* rewrite ──►  Express (server)  ──►  PostgreSQL
            same origin, cookie stays first-party   Routes → Controllers → Services → Repositories (SQL only)
                                                    Domain = pure functions (1RM, progression, plan)
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/DATABASE.md](docs/DATABASE.md).

## Authentication and security

- Passwords: bcrypt (12 rounds); rules enforced on both client and server (server is authoritative); no plaintext, never logged or returned.
- Sessions: the cookie `ft_token` (HttpOnly, SameSite=Lax, `Secure` in production) holds a JWT with a session id; the `sessions` row is the source of truth, so logout, password reset and "log out everywhere" revoke access immediately. Role is re-read from the database on every request.
- CSRF: SameSite=Lax plus an Origin allowlist (`WEB_ORIGIN`) and `Sec-Fetch-Site` check on every state-changing request.
- Reset/verification tokens: 32 random bytes, only the SHA-256 is stored, expiring and single-use; responses never reveal whether an email exists.
- Rate limits on auth and email endpoints; Zod validation on every input; parameterised SQL only; every workout/goal/record query is scoped to the authenticated user (other users' IDs return 404).
- Logs contain method, path and status only: no headers, cookies or query strings.
- Google sign-in: authorization-code flow with state, nonce and PKCE; the ID token's signature is verified against Google's JWKS and issuer, audience, expiry, nonce and `email_verified` are checked. **Not yet run against real Google credentials.**

More in [docs/AUTH.md](docs/AUTH.md).

## Testing

```bash
cd server && npm test                                   # 184 tests, in-memory Postgres, no setup
TEST_DATABASE_URL=postgres://user@localhost/db npm test # same suite on real PostgreSQL
npm run typecheck && npm run build
cd ../web && npm run typecheck && npm run build
```

The suite covers auth and validation, sessions and revocation, CSRF, role checks, ownership/isolation, workout CRUD, PR recalculation, the progression rules and the Google claim/signature checks (against a locally generated key pair).

**End-to-end (Playwright, real browser):** two specs in [`e2e/`](e2e) drive the running stack on a throwaway database:
1. client journey: register → Today's workout → save → PR on Progress → logout → protected-route redirect → login;
2. trainer journey: invite → client accepts → trainer assigns a plan → client sees it → unrelated users get 403 / never see it.

```bash
# stack running on :3000/:4000 with EMAIL_TRANSPORT=dev, NODE_ENV=development, E2E_AUTH_LIMIT=1000
cd e2e && npm install && npx playwright install chromium && npx playwright test
```

## Local setup

```bash
# 1. PostgreSQL 14+ running
cd server && cp .env.example .env     # set DATABASE_URL and JWT_SECRET (16+ chars)
npm install && npm run dev            # API on :4000, migrates and seeds on start

# 2. second terminal
cd web && npm install && npm run dev  # web on :3000, proxies /api to :4000
```

In development emails are not sent: they are captured in memory, and the Forgot Password page shows the captured reset link (loopback only, never in production).

## Try it with demo data

With the API's `.env` pointing at a **local** database (the script refuses `NODE_ENV=production` and remote hosts):

```bash
cd server && npm run seed:demo
```

Creates a demo trainer and client (`demo.trainer@fittrack.local`, `demo.client@fittrack.local`, password `Demo-Pass-2026`, demo only), about six weeks of workouts with realistic progression, goals, an assigned plan and a trainer note. Never use these credentials anywhere real.

Docker alternative (local demo only): `cp .env.example .env && docker compose up --build`. This stack runs the API in development mode; do not use it as a production config.

## Environment variables

Full list with defaults in [`server/.env.example`](server/.env.example); production checklist in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

| Variable | Where | Required | Purpose |
|---|---|---|---|
| `DATABASE_URL` | API | yes | PostgreSQL connection string (Neon: add `?sslmode=require`) |
| `JWT_SECRET` | API | yes | 32+ chars in production |
| `NODE_ENV` | API | prod | `production` |
| `WEB_ORIGIN` | API | prod | Public web URL (CSRF allowlist + emailed links) |
| `COOKIE_SECURE` | API | no | Defaults to `true` in production |
| `TRUST_PROXY` | API | no | Proxy hops in front of the API (default 1; 2 for Vercel → Render) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | API | prod | Real email; production refuses the dev mailer |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | API | no | Creates an admin on start |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | API | no | Enables "Continue with Google" |
| `API_URL` | Web (build time) | yes | URL of the API, baked into the `/api` rewrite |

## Deployment requirements

Web on Vercel (or any Node host), API on Render/Railway/AWS, database on Neon. The API runs migrations and exercise seeding on start; it needs outbound access to Neon, your SMTP server and (if enabled) Google. Run **one API instance** (see limitations). Step by step: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Known limitations

- A workout entry stores one weight/reps/sets triple per exercise, not per set, so you cannot log different reps for each set.
- The plan favors exercises you have not done recently, so a lift you just trained can drop out of the next session.
- Google sign-in and SMTP delivery are implemented and unit-tested but have not been exercised against the real services.
- Trainer invite, accept and plan assignment are browser-tested (Playwright); trainer notes, messaging and notifications have backend tests only; session scheduling has no UI.
- The `food_logs`, `progress_logs` and `subscriptions` tables are unused: there is no nutrition logging, AI assistant or billing. Session join links use a generic Jitsi URL; there is no video integration.
- The migration runner has no lock: do not start two API instances at the same moment on an un-migrated database.
- Docker images and GitHub workflows (including the e2e job) were written but not executed in the development environment; the e2e specs themselves pass locally.
- Only two browser e2e specs exist; most UI screens were checked by screenshots in Chromium only.
