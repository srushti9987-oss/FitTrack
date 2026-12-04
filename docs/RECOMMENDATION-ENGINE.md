# Recommendation engine

Source: `server/src/domain/progression.ts` (per-exercise rules), `server/src/domain/recommendation.ts` (weekly plan), `server/src/services/plan.ts` (loads data). All decision logic is pure functions; no database, randomness or LLM is involved. The same history always gives the same answer.

## Inputs (all from the database)

- Profile: goal, experience, days per week, session minutes, equipment.
- Per exercise: your sessions from the last 180 days, collapsed to one per exercise per day (the heaviest entry wins), newest first.
- Sessions logged in the last 14 days (`workoutsLast14d`) and days since the exercise was last trained.

## Prescription by goal

| Goal | Sets | Rep range | Target reps |
|---|---|---|---|
| strength | 4 (non-compound lifts use the build-muscle row) | 3–5 | top of range |
| build_muscle | 3 | 8–12 | top of range |
| lose_fat | 3 | 12–15 | top of range |
| maintain | 3 | 8–10 | top of range |

Beginners are capped at 3 sets.

## Per-exercise progression rules (in priority order)

1. **No history** → `start`: no weight is invented; the user picks a light load.
2. **Break of 14+ days** → `return`: 90% of the last weight (85% after 28+ days), rounded to 2.5 kg, never above the old load.
3. **Hit the top of the rep range on all planned sets:**
   - if the user logged fewer than half of the expected sessions in 14 days → `maintain` (no progression while the routine is unsteady);
   - otherwise `increase` by 2.5 kg (5 kg for beginners on leg lifts); the next target is the bottom of the rep range.
4. **Top reps but fewer sets than planned** → `maintain`: finish all sets first.
5. **Reps below the range** → `decrease` by 7.5%; if the previous session was also below the range at the same or a higher weight, by 10%.
6. **Reps inside the range** → `maintain` the weight, target one more rep.

Weights round to the nearest 2.5 kg.

## Weekly plan

- Split by days per week: 1 full body; 2–3 full body; 4 upper/lower; 5 push/pull/legs + upper/lower; 6 push/pull/legs ×2.
- Exercises per session = `floor(sessionMinutes / 10)` (12 for strength), between 3 and 8.
- Exercise score: compound bonus by goal, a heavy penalty for exercises harder than the user's level, a bonus for time since last trained (up to 14 days), a penalty for repeating within the plan. Ties go to the lower id.
- Equipment filter: `home_dumbbells` allows dumbbell and bodyweight exercises; `bodyweight` allows bodyweight only; `full_gym` allows everything.
- **Adaptation mode:** completion = sessions in last 14 days ÷ (2 × days per week). Under 0.5 → `ease` (one fewer exercise and set); 1.0 or more → `push` (one more set, max 5); otherwise `maintain`. No history → `maintain`.
- **Today's Workout** (`GET /api/plan/today`): sessions are done in rotation; the next one is (workouts logged since Monday) mod (sessions per week).

## Explanation

Each recommendation carries:

- `headline`: e.g. "Increase Bench Press from 40 kg to 42.5 kg."
- `reason`: e.g. "You completed 3 × 10 at 40 kg in your previous session 3 days ago, meeting the target of 10 reps for 3 sets. Add 2.5 kg and work in the 8–10 rep range."
- `rule`: the rule id that fired (`met_target`, `below_range`, `long_layoff`, …)
- `supporting`: last session, last three sessions, recent volume, estimated 1RM and its change, days since last session, 14-day adherence, rep range.

## Personal records

- Estimated 1RM = weight × (1 + reps / 30) (Epley); one rep is its own 1RM.
- The PR for an exercise is the set with the highest estimated 1RM (ties: earliest date).
- Workout create, update and delete run in a transaction and rebuild the PRs for every affected exercise from the stored sets, so edits and deletes cannot leave stale records.
- PR history (`GET /api/stats/exercise/:id`) is derived from the sets each time: every point where the estimated 1RM went up.

## Limits of the approach

- One weight/reps/sets triple per exercise per workout (no per-set data), so "completed sets" means the logged set count.
- Constants (2.5 kg steps, 7.5% / 10% reductions, 14/28-day thresholds) are sensible defaults, not individually tuned or clinically validated.
- No fatigue, sleep or injury signals.
