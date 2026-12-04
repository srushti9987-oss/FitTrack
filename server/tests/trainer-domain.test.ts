import { describe, expect, it } from "vitest";
import { attention, mondayOf, nutritionAdherencePct, workoutAdherencePct } from "../src/domain/trainer";

const base = { today: "2025-03-20", activeSince: "2025-01-01", lastWorkoutDate: "2025-03-19", workoutsLast14d: 6, plannedPerWeek: 3, lastFoodLogDate: null as string | null };
describe("trainer domain", () => {
  it("workout adherence is capped and handles zero plan", () => {
    expect(workoutAdherencePct(3, 3)).toBe(50); expect(workoutAdherencePct(6, 3)).toBe(100); expect(workoutAdherencePct(9, 3)).toBe(100); expect(workoutAdherencePct(2, 0)).toBe(0);
  });
  it("nutrition adherence is null without data or target, never 0", () => {
    expect(nutritionAdherencePct([], 2000)).toBeNull(); expect(nutritionAdherencePct([2000], null)).toBeNull();
    expect(nutritionAdherencePct([2000, 1500, 2200, 3000], 2000)).toBe(50);   // 2000 and 2200 are inside 80–115%
  });
  it("flags nothing for a healthy client", () => { expect(attention(base)).toEqual({ needsAttention: false, reasons: [] }); });
  it("flags long gaps without workouts", () => { expect(attention({ ...base, lastWorkoutDate: "2025-03-10" }).reasons).toEqual(["No workout in 10 days"]); });
  it("flags never-started clients only after a week", () => {
    expect(attention({ ...base, lastWorkoutDate: null, workoutsLast14d: 0, activeSince: "2025-03-18" }).needsAttention).toBe(false);
    expect(attention({ ...base, lastWorkoutDate: null, workoutsLast14d: 0, activeSince: "2025-03-01" }).reasons).toEqual(["No workouts logged yet"]);
  });
  it("flags low adherence when training recently but rarely", () => { expect(attention({ ...base, workoutsLast14d: 1 }).reasons).toEqual(["Missed most planned sessions"]); });
  it("flags nutrition only for clients who log, never for those who never started", () => {
    expect(attention({ ...base, lastFoodLogDate: null }).needsAttention).toBe(false);
    expect(attention({ ...base, lastFoodLogDate: "2025-03-10" }).reasons).toEqual(["No nutrition logged in 10 days"]);
  });
  it("mondayOf", () => { expect(mondayOf("2025-03-20")).toBe("2025-03-17"); expect(mondayOf("2025-03-16")).toBe("2025-03-10"); });
});
