import { type Db, type Queryable } from "./db";
import { exercisesRepo } from "./repositories/exercises";

// [name, muscle, equipment, difficulty, compound]
const E: [string, string, string, string, boolean][] = [
  ["Barbell Squat", "legs", "barbell", "intermediate", true], ["Goblet Squat", "legs", "dumbbell", "beginner", true], ["Leg Press", "legs", "machine", "beginner", true],
  ["Romanian Deadlift", "legs", "barbell", "intermediate", true], ["Walking Lunge", "legs", "dumbbell", "beginner", true], ["Bulgarian Split Squat", "legs", "dumbbell", "advanced", true],
  ["Leg Curl", "legs", "machine", "beginner", false], ["Leg Extension", "legs", "machine", "beginner", false], ["Standing Calf Raise", "legs", "machine", "beginner", false],
  ["Bench Press", "chest", "barbell", "intermediate", true], ["Incline Dumbbell Press", "chest", "dumbbell", "beginner", true], ["Push-Up", "chest", "bodyweight", "beginner", true],
  ["Chest Fly", "chest", "cable", "beginner", false], ["Dips", "chest", "bodyweight", "advanced", true],
  ["Deadlift", "back", "barbell", "advanced", true], ["Barbell Row", "back", "barbell", "intermediate", true], ["Lat Pulldown", "back", "machine", "beginner", true],
  ["Pull-Up", "back", "bodyweight", "advanced", true], ["Seated Cable Row", "back", "cable", "beginner", true], ["Face Pull", "back", "cable", "beginner", false],
  ["Overhead Press", "shoulders", "barbell", "intermediate", true], ["Dumbbell Shoulder Press", "shoulders", "dumbbell", "beginner", true], ["Lateral Raise", "shoulders", "dumbbell", "beginner", false], ["Rear Delt Fly", "shoulders", "dumbbell", "beginner", false],
  ["Barbell Curl", "arms", "barbell", "beginner", false], ["Hammer Curl", "arms", "dumbbell", "beginner", false], ["Triceps Pushdown", "arms", "cable", "beginner", false], ["Skull Crusher", "arms", "barbell", "intermediate", false],
  ["Plank", "core", "bodyweight", "beginner", false], ["Hanging Leg Raise", "core", "bodyweight", "intermediate", false], ["Cable Crunch", "core", "cable", "beginner", false], ["Ab Wheel Rollout", "core", "bodyweight", "advanced", false],
];

export async function seedExercises(db: Queryable) {
  if (await exercisesRepo.count(db)) return;
  for (const [name, muscleGroup, equipment, difficulty, isCompound] of E) await exercisesRepo.insert(db, { name, muscleGroup, equipment, difficulty, isCompound });
}
export type { Db };
