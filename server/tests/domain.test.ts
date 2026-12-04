import { describe, expect, it } from "vitest";
import { bmi, bmiCategory, bmr, calorieTarget, computeMetrics, tdee } from "../src/domain/health";
import { bestRecord, estimate1RM } from "../src/domain/records";
import { adaptation, prescribe, recommend, scoreExercise, type Ex, type RecInput } from "../src/domain/recommendation";

describe("health metrics", () => {
  it("calculates BMI and category", () => { expect(bmi(70, 175)).toBe(22.9); expect(bmiCategory(22.9)).toBe("Healthy weight"); expect(bmiCategory(31)).toBe("Obese"); });
  it("uses Mifflin-St Jeor for BMR", () => { expect(bmr("male", 80, 180, 30)).toBe(1780); expect(bmr("female", 60, 165, 25)).toBe(1345); });
  it("scales TDEE by activity", () => expect(tdee(1780, "moderate")).toBe(2759));
  it("applies the goal and a safety floor", () => {
    expect(calorieTarget(2759, "lose_fat", "male")).toBe(2259);
    expect(calorieTarget(1500, "lose_fat", "female")).toBe(1200);
    expect(calorieTarget(2000, "build_muscle", "male")).toBe(2300);
  });
  it("returns null until the profile is complete", () => {
    expect(computeMetrics({ age: null, sex: null, heightCm: null, weightKg: null, activityLevel: "moderate", goal: "maintain" })).toBeNull();
    const m = computeMetrics({ age: 30, sex: "male", heightCm: 180, weightKg: 80, activityLevel: "moderate", goal: "build_muscle" })!;
    expect(m.calorieTarget).toBe(3059); expect(m.proteinG).toBe(152);
  });
});

describe("personal records", () => {
  it("estimates 1RM with Epley", () => { expect(estimate1RM(100, 1)).toBe(100); expect(estimate1RM(100, 5)).toBe(116.7); });
  it("picks the best set by estimated 1RM", () => {
    const best = bestRecord([{ workoutId: 1, date: "2026-01-01", weightKg: 100, reps: 5 }, { workoutId: 2, date: "2026-01-08", weightKg: 90, reps: 10 }, { workoutId: 3, date: "2026-01-15", weightKg: 105, reps: 3 }]);
    expect(best).toMatchObject({ weightKg: 90, reps: 10 });
  });
  it("returns null with no sets", () => expect(bestRecord([])).toBeNull());
});

const ex = (id: number, muscleGroup: Ex["muscleGroup"], isCompound: boolean, difficulty: Ex["difficulty"] = "beginner"): Ex => ({ id, name: `Ex${id}`, muscleGroup, isCompound, difficulty, equipment: "barbell" });
const catalog: Ex[] = [
  ex(1, "legs", true), ex(2, "legs", false), ex(3, "chest", true), ex(4, "chest", false), ex(5, "back", true), ex(6, "back", false),
  ex(7, "shoulders", true), ex(8, "shoulders", false), ex(9, "arms", false), ex(10, "core", false), ex(11, "legs", true, "advanced"),
];
const base = (o: Partial<RecInput> = {}): RecInput => ({ goal: "build_muscle", experience: "beginner", daysPerWeek: 3, sessionMinutes: 60, exercises: catalog, last: {}, workoutsLast14d: 0, ...o });

describe("recommendation engine", () => {
  it("creates one session per training day", () => { for (const d of [1, 2, 3, 4, 5, 6]) expect(recommend(base({ daysPerWeek: d })).sessions).toHaveLength(d); });
  it("only picks exercises for the session's focus muscles", () => {
    const upper = recommend(base({ daysPerWeek: 4 })).sessions[0];
    expect(upper.name).toBe("Upper A");
    expect(upper.exercises.every((e) => upper.focus.includes(e.muscleGroup))).toBe(true);
  });
  it("penalises exercises above the user's level", () => expect(scoreExercise(catalog[10], base(), new Set())).toBeLessThan(scoreExercise(catalog[0], base(), new Set())));
  it("puts compound lifts first", () => { const s = recommend(base({ daysPerWeek: 3 })).sessions[0].exercises; expect(s[0].exerciseId).toBeDefined(); expect(["Ex1", "Ex3", "Ex5", "Ex7"]).toContain(s[0].name); });
  it("varies exercises between full-body days", () => {
    const [a, b] = recommend(base({ daysPerWeek: 3 })).sessions;
    expect(a.exercises.map((e) => e.exerciseId)).not.toEqual(b.exercises.map((e) => e.exerciseId));
  });
  it("scales exercise count with session length", () => {
    const short = recommend(base({ sessionMinutes: 30 })).sessions[0].exercises.length;
    const long = recommend(base({ sessionMinutes: 90 })).sessions[0].exercises.length;
    expect(long).toBeGreaterThan(short);
  });
});

describe("adaptive difficulty", () => {
  const bench = catalog[2];
  it("adds weight after hitting the top of the rep range", () => expect(prescribe(bench, base({ last: { 3: { weightKg: 60, reps: 12, daysAgo: 3 } } }), "maintain")).toMatchObject({ weightKg: 62.5, targetReps: 8 }));
  it("adds 5 kg on leg lifts", () => expect(prescribe(catalog[0], base({ last: { 1: { weightKg: 100, reps: 12, daysAgo: 3 } } }), "maintain").weightKg).toBe(105));
  it("deloads when reps fall below the range", () => expect(prescribe(bench, base({ last: { 3: { weightKg: 60, reps: 5, daysAgo: 3 } } }), "maintain").weightKg).toBe(55));
  it("keeps the weight and aims for one more rep inside the range", () => expect(prescribe(bench, base({ last: { 3: { weightKg: 60, reps: 9, daysAgo: 3 } } }), "maintain")).toMatchObject({ weightKg: 60, targetReps: 10 }));
  it("has no weight suggestion without history", () => expect(prescribe(bench, base(), "maintain").weightKg).toBeNull());
  it("eases off after missed sessions and pushes after a full block", () => {
    const hist = { 3: { weightKg: 60, reps: 9, daysAgo: 3 } };
    expect(adaptation(base({ last: hist, workoutsLast14d: 1 }))).toBe("ease");
    expect(adaptation(base({ last: hist, workoutsLast14d: 6 }))).toBe("push");
    expect(adaptation(base({ last: hist, workoutsLast14d: 4 }))).toBe("maintain");
    expect(adaptation(base({ workoutsLast14d: 0 }))).toBe("maintain");
  });
  it("trims volume when easing", () => {
    const hist = { 3: { weightKg: 60, reps: 9, daysAgo: 3 } };
    const normal = recommend(base({ experience: "intermediate", last: hist, workoutsLast14d: 4 })).sessions[0].exercises[0].sets;
    const eased = recommend(base({ experience: "intermediate", last: hist, workoutsLast14d: 1 })).sessions[0].exercises[0].sets;
    expect(eased).toBeLessThan(normal);
  });
});
