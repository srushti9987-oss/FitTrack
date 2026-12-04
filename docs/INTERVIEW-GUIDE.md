# Interview guide

Short, honest answers based on what is in this repository. Say "I didn't build that" when asked about something in the limitations list.

## 60-second pitch

FitTrack is an adaptive strength-training tracker. You log workouts, and instead of just storing them, it tells you what to lift next and why: if you hit all your target reps it raises the weight by 2.5 kg, if you fell short it holds or lowers it, and after a long break it restarts you lighter. The recommendation is deterministic code, not an LLM, and every suggestion comes with a reason built from your own logged numbers. It is a Next.js + Express + PostgreSQL app in TypeScript with cookie-based sessions I can revoke, CSRF protection, user-scoped data access, personal records that are recalculated on every edit or delete, and 184 automated tests running on both in-memory and real Postgres.

## 3-minute demo

1. **(20s) Register** with a weak password to show live rules and server errors, then a valid one. Mention: validation runs in the browser *and* on the server.
2. **(30s) Dashboard** (empty), then **Log workout**: add Bench Press 3×8 at 60 kg and Squat 3×8 at 80 kg, and one older session via the date field.
3. **(60s) Today's Workout:** show a recommendation card: "Increase … from 60 kg to 62.5 kg", the reason sentence, last three sessions, and open "Data behind this". Change a number and save the session from the same screen.
4. **(30s) Progress:** pick the exercise: best weight, estimated 1RM, PR history. Go back, edit the heaviest workout to a lower weight and show the PR drop (recalculated, not stale).
5. **(20s) Security:** log out; open a protected URL and get redirected; log back in. Mention the `sessions` table and that "log out everywhere" revokes all.
6. **(20s) Close:** run `npm test` (184 tests) or show the test names; mention what is *not* built (limitations).

## Why these technologies

**Why Next.js?** The App Router gives routing, layouts and a production build with little setup, and its `/api` rewrite lets the browser talk to one origin, so the HttpOnly cookie is first-party and I need no CORS config. Most pages are client-rendered because they depend on the logged-in user.

**Why TypeScript?** Shared mental model across web and API, and the compiler catches shape mismatches (for example the recommendation `Explanation` type is used by the engine, the API and the UI). Zod validates at runtime where types cannot help.

**Why PostgreSQL?** The data is relational (users → workouts → entries → exercises) and I want constraints (CHECK ranges, UNIQUE, foreign keys with cascades) and real transactions. Neon gives hosted Postgres.

**Why Express?** Small, well understood, and I wanted explicit control of middleware order (CSRF → rate limit → auth → role). It does not impose structure, so I added the layers myself.

**Why layered architecture?** Routes → controllers → services → repositories. Controllers only parse and respond, services hold rules and transactions, repositories are the only place with SQL, and the domain folder is pure functions. That is why the recommendation engine can be unit-tested with no database and why every query's ownership filter lives in one place.

## Authentication and security

**How does authentication work?** Register/login verifies the password with bcrypt, creates a row in `sessions`, and sets a JWT (`{sub, sid}`) in the HttpOnly cookie `ft_token`. On each request the middleware verifies the JWT, loads the session row (must be unrevoked and unexpired) and the user, and attaches `req.user`. Google sign-in uses the same session afterwards.

**How does password security work?** bcrypt with 12 rounds, no plaintext anywhere, hashes never returned by the API, rules enforced on the server (the browser copy is only for feedback). Login failures give the same message for an unknown email and a wrong password, and a dummy hash comparison is made for unknown emails to keep timing similar. Reset tokens are 32 random bytes, only the SHA-256 is stored, they expire in an hour, are single-use, and resetting revokes all sessions.

**How do sessions and logout work?** A JWT alone cannot be revoked, so the `sessions` row is the source of truth. Logout sets `revoked_at`; "log out everywhere" revokes all of a user's sessions; password reset does the same. Because the row is checked on every request, a stolen or old cookie stops working immediately.

**How does CSRF protection work?** Cookies are SameSite=Lax, and state-changing requests (anything but GET/HEAD/OPTIONS) must carry an `Origin` in the `WEB_ORIGIN` allowlist, or, if there is no Origin, must not have `Sec-Fetch-Site: cross-site`. Requests without either header come from non-browser clients that have no ambient cookies. There is no CSRF token; the trade-off is that the check depends on browsers sending these headers.

**How does RBAC work?** The `users.role` column (user, trainer, admin) is re-read from the database on every request (not trusted from the token). `requireRole` guards admin and trainer routes. "Client" is not a role: it is derived from an active `trainer_clients` row, and trainer access to a client's data requires that active relationship (otherwise 404).

**How is user data isolated?** Every repository query for user-owned data includes `user_id` from the session, never from the request. Asking for another user's workout ID returns 404, not 403, so IDs cannot be probed. Tests try to GET, PUT and DELETE another user's workout and read another user's records and stats.

## Workouts, PRs, recommendations

**How does workout CRUD work?** `POST/PUT/PATCH/DELETE /api/workouts`. A workout has a date, title and entries; each entry is one exercise with sets, reps and weight. Zod validates input, the service runs the writes in a transaction, and the response includes any new PRs.

**How is a PR calculated?** Estimated 1RM = weight × (1 + reps/30) (Epley). The PR for an exercise is the set with the highest estimate (ties go to the earliest date). After every create, update and delete, the service rebuilds the PR rows for every affected exercise from the stored entries, inside the same transaction, so nothing goes stale. PR history is derived from the sets on demand.

**How does the recommendation engine work?** Given your last sessions for an exercise, it picks the first matching rule: no history → start light; 14+ days off → restart at 90% (85% after 28 days); hit the top of the rep range on all sets → +2.5 kg (hold if you missed most of your recent sessions); hit reps but fewer sets → finish the sets first; below the rep range → −7.5% (−10% if repeated); otherwise hold and aim for one more rep. The weekly plan chooses exercises by a transparent score and picks a split from days per week. Output includes headline, reason, rule id and supporting data. Details: [RECOMMENDATION-ENGINE.md](RECOMMENDATION-ENGINE.md).

**Why deterministic instead of an LLM?** Training load is a safety-adjacent decision, so I want it explainable, reproducible and testable: the same history must give the same answer, and I can write a test for each rule. An LLM would add cost, latency, nondeterminism and a risk of confident wrong advice. The trade-off is that the rules are simple and not personalised beyond the signals I use.

## Database, transactions, testing

**How is the database structured?** `users` 1:1 `profiles`; `users` → `workouts` → `workout_entries` → `exercises`; `personal_records` and `goals` unique per (user, exercise); `sessions` and `auth_tokens` for auth; `oauth_identities` for Google. Constraints: CHECK ranges, UNIQUE emails/exercise names, foreign keys with cascade deletes. Trainer, messaging and notification tables exist too. See [DATABASE.md](DATABASE.md).

**How are transactions used?** `withTx` wraps BEGIN/COMMIT/ROLLBACK on one pooled connection. Workout writes (workout + entries + PR rebuild) are atomic; registration creates the user and default profile together; password reset consumes the token and changes the password together.

**How was testing implemented?** Vitest + Supertest against the real Express app. By default the database is pg-mem (in-memory Postgres, no setup); with `TEST_DATABASE_URL` the same 184 tests run against real PostgreSQL 16, which confirms nothing depends on pg-mem quirks. Tests cover validation, auth flows, session revocation, CSRF, roles, ownership, PR recalculation, each progression rule, and the Google signature/claim checks using a locally generated key pair. Two Playwright end-to-end specs drive a real browser through the client journey (register → Today → save → PR → logout → login) and the trainer journey (invite → accept → assign plan → isolation checks); most other screens have no automated UI tests.

## Reflection

**Biggest technical challenge?** Making auth revocable and keeping derived data correct. Plain JWTs cannot be revoked, so I moved the truth to a `sessions` table and re-read role/verification per request. For PRs, an incremental "update if better" approach breaks on edits and deletes, so I recompute from the sets in the same transaction. A smaller one: supporting both pg-mem and real Postgres in tests required avoiding SQL features pg-mem lacks.

**Biggest limitation?** A workout entry stores one weight/reps/sets triple per exercise, not individual sets, so you cannot log 10, 9, 8 reps; the engine's "completed sets" is just the logged set count. Also: Google sign-in and email delivery are tested only with stand-ins, not real services.

**What would I improve in version 2?** Per-set logging (a `workout_sets` table, with a safe migration and backfill); try the Google and SMTP paths against real services; a migration lock and a Redis-backed rate limiter for multi-instance deployment; more browser tests beyond the two Playwright journeys; an audit of the exercise-rotation rule so a lift you are progressing does not drop out of the plan; then, on top of a stable core, features like nutrition logging.

## Questions to expect, with honest answers

- *Is the trainer/messaging part finished?* The backend and API tests exist; the UI was typechecked and built but not browser-tested, session scheduling has no UI, and it is not part of the demo.
- *Have you deployed it?* The configuration and Docker files are ready and documented, but the deployment itself needs your accounts; the first deploy should follow the checklist in `docs/DEPLOYMENT.md`.
- *Is Google login production-ready?* The server-side validation (state, nonce, PKCE, signature, claims) is implemented and unit-tested; it has not been run against real Google credentials.

## Extra questions for the trainer ↔ client and e2e work

**How do you stop a trainer reading another trainer's client (IDOR)?** Role middleware only says "is a trainer". Every client-data service call then runs `assertActive(trainerId, clientId)` against the `trainer_clients` table (status ACTIVE) before any query, so guessing a client id returns 403/404. Revoking a relationship removes access immediately. The Playwright trainer spec also checks that a non-trainer and the client themself get 403 on trainer endpoints.

**Why do invites use a token and not just an id?** The invite is addressed to an email; only the verified owner of that email can accept. The emailed token is 32 random bytes and only its SHA-256 is stored; it expires in 14 days and is single-use.

**How do the e2e tests get past email verification without sending mail?** In development the API uses a `DevMailer` that keeps mail in memory and exposes a loopback-only `/api/dev/outbox`. That route does not exist in production. The e2e job uses a throwaway database.

**Why did you add `E2E_AUTH_LIMIT`?** The auth rate limit (20 per 15 minutes per IP) is correct for production but blocks repeated test runs. The override is read only when `NODE_ENV` is not production; production behaviour is unchanged.

**Is the demo seed safe?** `npm run seed:demo` refuses `NODE_ENV=production` and any non-local database host unless `SEED_ALLOW_REMOTE=yes`, goes through the service layer, and is idempotent.
