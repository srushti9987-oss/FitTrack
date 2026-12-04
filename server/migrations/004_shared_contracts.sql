-- 004: data shared by several modules (progress, nutrition logging, onboarding preferences, entitlements).

CREATE TABLE progress_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  logged_on DATE NOT NULL,
  weight_kg NUMERIC(5,1) NOT NULL CHECK (weight_kg BETWEEN 30 AND 300),
  note TEXT NOT NULL DEFAULT '',
  UNIQUE (user_id, logged_on)
);

-- What the user actually ate. Written by the nutrition module, read by insights/trainer dashboards.
CREATE TABLE food_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  logged_on DATE NOT NULL,
  label TEXT NOT NULL,
  calories NUMERIC(7,1) NOT NULL CHECK (calories >= 0),
  protein_g NUMERIC(6,1) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  carbs_g NUMERIC(6,1) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),
  fat_g NUMERIC(6,1) NOT NULL DEFAULT 0 CHECK (fat_g >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX food_logs_user_day ON food_logs (user_id, logged_on);

ALTER TABLE profiles ADD COLUMN diet TEXT NOT NULL DEFAULT 'any' CHECK (diet IN ('any','vegetarian','eggetarian','vegan'));
ALTER TABLE profiles ADD COLUMN allergies TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN meals_per_day INTEGER NOT NULL DEFAULT 3 CHECK (meals_per_day BETWEEN 2 AND 6);
ALTER TABLE profiles ADD COLUMN budget_inr_per_day INTEGER CHECK (budget_inr_per_day IS NULL OR budget_inr_per_day BETWEEN 50 AND 5000);
ALTER TABLE profiles ADD COLUMN cook_minutes INTEGER CHECK (cook_minutes IS NULL OR cook_minutes BETWEEN 5 AND 240);
ALTER TABLE profiles ADD COLUMN equipment TEXT NOT NULL DEFAULT 'full_gym' CHECK (equipment IN ('full_gym','home_dumbbells','bodyweight'));
ALTER TABLE profiles ADD COLUMN onboarded_at TIMESTAMPTZ;

-- Entitlements. No payment provider is wired: rows are written by a future Stripe/Razorpay webhook (or an admin).
CREATE TABLE subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('free','trainer','pro')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','trialing','past_due','canceled')),
  provider TEXT,
  provider_ref TEXT,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_user ON subscriptions (user_id, status);
