-- 003: trainer/client platform schema (additive). 'client' is derived from an ACTIVE trainer_clients row, not a role.

CREATE TABLE trainer_clients (
  id SERIAL PRIMARY KEY,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES users(id) ON DELETE CASCADE,          -- NULL until the invitee accepts
  invite_email TEXT NOT NULL,
  invite_token_hash TEXT UNIQUE,                                      -- SHA-256 of the emailed token
  invite_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK (client_id IS NULL OR client_id <> trainer_id)
);
CREATE INDEX trainer_clients_trainer ON trainer_clients (trainer_id, status);
CREATE INDEX trainer_clients_client ON trainer_clients (client_id, status);
CREATE INDEX trainer_clients_email ON trainer_clients (invite_email);

-- A template has client_id NULL; assigning copies it to a plan owned by the same trainer with client_id set.
CREATE TABLE workout_plans (
  id SERIAL PRIMARY KEY,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  source_plan_id INTEGER REFERENCES workout_plans(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX workout_plans_trainer ON workout_plans (trainer_id);
CREATE INDEX workout_plans_client ON workout_plans (client_id);

CREATE TABLE workout_plan_days (
  id SERIAL PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL
);
CREATE INDEX plan_days_plan ON workout_plan_days (plan_id);

CREATE TABLE workout_plan_exercises (
  id SERIAL PRIMARY KEY,
  day_id INTEGER NOT NULL REFERENCES workout_plan_days(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  sets INTEGER NOT NULL CHECK (sets BETWEEN 1 AND 20),
  reps INTEGER NOT NULL CHECK (reps BETWEEN 1 AND 100),
  weight_kg NUMERIC(6,1) CHECK (weight_kg IS NULL OR weight_kg >= 0),
  rest_sec INTEGER NOT NULL DEFAULT 90 CHECK (rest_sec BETWEEN 0 AND 900),
  instructions TEXT NOT NULL DEFAULT ''
);
CREATE INDEX plan_ex_day ON workout_plan_exercises (day_id);

-- Which plan day a logged workout fulfilled (completion tracking for assigned plans).
ALTER TABLE workouts ADD COLUMN plan_day_id INTEGER REFERENCES workout_plan_days(id) ON DELETE SET NULL;

-- Trainer's private notes about a client. Clients never see these.
CREATE TABLE client_notes (
  id SERIAL PRIMARY KEY,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (body <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX client_notes_pair ON client_notes (trainer_id, client_id);

CREATE TABLE conversations (
  id SERIAL PRIMARY KEY,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at TIMESTAMPTZ,
  UNIQUE (trainer_id, client_id)
);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (body <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX messages_conv ON messages (conversation_id, id);

CREATE TABLE trainer_sessions (
  id SERIAL PRIMARY KEY,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 10 AND 240),
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','COMPLETED','CANCELLED')),
  video_provider TEXT NOT NULL DEFAULT 'jitsi',
  join_url TEXT,
  agenda TEXT NOT NULL DEFAULT '',                                    -- visible to the client
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX trainer_sessions_trainer ON trainer_sessions (trainer_id, starts_at);
CREATE INDEX trainer_sessions_client ON trainer_sessions (client_id, starts_at);

-- Private to the trainer; never returned to the client.
CREATE TABLE session_notes (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL UNIQUE REFERENCES trainer_sessions(id) ON DELETE CASCADE,
  trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  discussion TEXT NOT NULL DEFAULT '',
  exercises TEXT NOT NULL DEFAULT '',
  observations TEXT NOT NULL DEFAULT '',
  follow_up TEXT NOT NULL DEFAULT '',
  next_focus TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT,
  dedupe_key TEXT,                                                    -- same key = same notification (anti-spam)
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_user ON notifications (user_id, read_at, id);
