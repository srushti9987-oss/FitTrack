# Database

PostgreSQL 14+. Schema is created by the forward-only migrations in `server/migrations/`, applied in filename order on API start and recorded in `schema_migrations`. A migration is never edited after it has been applied.

| File | Adds |
|---|---|
| `001_init.sql` | users, profiles, exercises, workouts, workout_entries, goals, personal_records |
| `002_auth.sql` | email-verification/last-login columns, `trainer` role, sessions, auth_tokens, audit_log |
| `003_social.sql` | trainer_clients, workout_plans (+days, +exercises), client_notes, conversations, messages, trainer_sessions, session_notes, notifications |
| `004_shared_contracts.sql` | progress_logs, food_logs, subscriptions, extra profile columns (diet, meals, budget, cook time, equipment) |
| `005_oauth.sql` | oauth_identities (`CREATE TABLE IF NOT EXISTS`, safe to re-run) |

`002` also replaces the `users.role` CHECK constraint (`DROP CONSTRAINT IF EXISTS` then add) to allow the `trainer` role. It does not touch data. No migration drops a table or truncates data.

## Core tables (used by the main product)

| Table | Key columns and rules |
|---|---|
| `users` | `email` UNIQUE, `password_hash` (bcrypt), `role` IN (user, trainer, admin), `email_verified_at`, `last_login_at`, `password_changed_at` |
| `profiles` | 1:1 with users (`user_id` PK, cascade). Age, sex, height, weight, activity, `goal`, `experience`, `days_per_week` (1–6), `session_minutes`, `equipment` — all CHECK-constrained |
| `exercises` | `name` UNIQUE, `muscle_group`, `equipment`, `difficulty`, `is_compound`; 32 seeded rows; index on muscle_group |
| `workouts` | `user_id` → users (cascade), `performed_on` DATE, `title`, `duration_min`, `notes`; index (user_id, performed_on) |
| `workout_entries` | `workout_id` → workouts (cascade), `exercise_id` → exercises, `sets` 1–20, `reps` 1–100, `weight_kg` ≥ 0; indexes on workout_id, exercise_id |
| `goals` | UNIQUE (user_id, exercise_id), `target_kg` > 0 |
| `personal_records` | UNIQUE (user_id, exercise_id): `weight_kg`, `reps`, `estimated_1rm`, `achieved_on`. Rebuilt from workout_entries on every workout write |
| `sessions` | `id` (random text), `user_id`, `expires_at`, `revoked_at`, `last_seen_at`, user agent, ip. Source of truth for logins |
| `auth_tokens` | `kind` IN (verify_email, reset_password, change_email), `token_hash` UNIQUE (SHA-256; the raw token is never stored), `expires_at`, `used_at` |
| `oauth_identities` | UNIQUE (provider, provider_user_id) and UNIQUE (user_id, provider); `provider` = google; cascade on user delete |
| `audit_log` | Auth events (register, login, login_failed, logout, logout_all, password_reset(_requested), password_changed, email_verified, email_change(d/_requested), oauth_linked, login_google); user_id set null on user delete |

Data-ownership rule: everything a user creates hangs off `users.id` with `ON DELETE CASCADE`, so deleting an account removes its data.

## Secondary tables (trainer/messaging backend)

`trainer_clients` (status PENDING/ACTIVE/REVOKED, trainer ≠ client), `workout_plans`, `workout_plan_days`, `workout_plan_exercises`, `client_notes`, `conversations`, `messages`, `trainer_sessions`, `session_notes`, `notifications`. They have their own indexes and CHECKs; see `003_social.sql`.

## Placeholder tables (no feature uses them for writing)

`food_logs`, `progress_logs` (read by the trainer client-detail endpoints, never written by any endpoint), `subscriptions` (read by the plan-limit check, defaults to the free plan; there is no billing flow).

## Transactions

`withTx` (`server/src/db.ts`) wraps BEGIN/COMMIT/ROLLBACK on one pooled client. Used by workout create/update/delete (workout + entries + PR rebuild), registration, password reset/change, trainer plan writes and message insert.

## Notes

- No card data and no raw tokens are stored; password hashes are never included in any API response.
- `users.created_at` and some early columns are `TIMESTAMP` (no time zone); later tables use `TIMESTAMPTZ`.
- Real-Postgres tests create a schema per test app; production uses the default schema.
