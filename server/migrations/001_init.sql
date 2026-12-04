CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age INTEGER CHECK (age IS NULL OR age BETWEEN 13 AND 100),
  sex TEXT CHECK (sex IS NULL OR sex IN ('male','female')),
  height_cm NUMERIC(5,1) CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 250),
  weight_kg NUMERIC(5,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 30 AND 300),
  activity_level TEXT NOT NULL DEFAULT 'moderate' CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
  goal TEXT NOT NULL DEFAULT 'maintain' CHECK (goal IN ('lose_fat','build_muscle','maintain','strength')),
  experience TEXT NOT NULL DEFAULT 'beginner' CHECK (experience IN ('beginner','intermediate','advanced')),
  days_per_week INTEGER NOT NULL DEFAULT 3 CHECK (days_per_week BETWEEN 1 AND 6),
  session_minutes INTEGER NOT NULL DEFAULT 60 CHECK (session_minutes BETWEEN 20 AND 180),
  updated_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE exercises (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  muscle_group TEXT NOT NULL CHECK (muscle_group IN ('chest','back','legs','shoulders','arms','core')),
  equipment TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner','intermediate','advanced')),
  is_compound BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX exercises_muscle ON exercises (muscle_group);

CREATE TABLE workouts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  performed_on DATE NOT NULL,
  title TEXT NOT NULL,
  duration_min INTEGER CHECK (duration_min IS NULL OR duration_min BETWEEN 1 AND 600),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX workouts_user_date ON workouts (user_id, performed_on);

CREATE TABLE workout_entries (
  id SERIAL PRIMARY KEY,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  sets INTEGER NOT NULL CHECK (sets BETWEEN 1 AND 20),
  reps INTEGER NOT NULL CHECK (reps BETWEEN 1 AND 100),
  weight_kg NUMERIC(6,1) NOT NULL CHECK (weight_kg >= 0),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_workout ON workout_entries (workout_id);
CREATE INDEX entries_exercise ON workout_entries (exercise_id);

CREATE TABLE goals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  target_kg NUMERIC(6,1) NOT NULL CHECK (target_kg > 0),
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_id)
);

CREATE TABLE personal_records (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id),
  weight_kg NUMERIC(6,1) NOT NULL,
  reps INTEGER NOT NULL,
  estimated_1rm NUMERIC(7,1) NOT NULL,
  achieved_on DATE NOT NULL,
  UNIQUE (user_id, exercise_id)
);
