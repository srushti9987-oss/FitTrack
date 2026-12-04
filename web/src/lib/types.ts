export type Role = "user" | "trainer" | "admin";
/** `isClient` is derived by the server from an ACTIVE trainer relationship; it is not a stored role. */
export interface User { id: number; email: string; name: string; role: Role; emailVerified: boolean; isClient?: boolean }
export interface Page<T> { items: T[]; total: number; page: number; pages: number }
export interface Exercise { id: number; name: string; muscleGroup: string; equipment: string; difficulty: string; isCompound: boolean }
export interface Entry { id?: number; exerciseId: number; exercise?: string; muscleGroup?: string; sets: number; reps: number; weightKg: number }
export interface Workout { id: number; date: string; title: string; durationMin: number | null; notes: string; entries: Entry[] }
export interface PRecord { exerciseId: number; exercise: string; muscleGroup: string; weightKg: number; reps: number; estimated1rm: number; achievedOn: string }
export interface Metrics { bmi: number; bmiCategory: string; bmr: number; tdee: number; calorieTarget: number; proteinG: number; fatG: number; carbsG: number }
export interface Profile { age: number | null; sex: "male" | "female" | null; heightCm: number | null; weightKg: number | null; activityLevel: string; goal: string; experience: string; daysPerWeek: number; sessionMinutes: number; diet: "any" | "vegetarian" | "eggetarian" | "vegan"; allergies: string; mealsPerDay: number; budgetInrPerDay: number | null; cookMinutes: number | null; equipment: "full_gym" | "home_dumbbells" | "bodyweight"; onboarded: boolean }
export interface Summary { totalWorkouts: number; avgMinutes: number | null; totalVolumeKg: number; streak: number; workoutsThisWeek: number; personalRecords: number; topRecords: PRecord[] }
export interface Goal { id: number; exerciseId: number; exercise: string; targetKg: number; bestKg: number; progress: number; achieved: boolean }
export interface SessionPerf { date: string; sets: number; reps: number; weightKg: number }
export type RecAction = "start" | "increase" | "maintain" | "decrease" | "return";
export interface Explanation {
  action: RecAction; rule: string; headline: string; reason: string;
  supporting: { lastSession: SessionPerf | null; recentSessions: SessionPerf[]; daysSinceLast: number | null; targetReps: number; repRange: [number, number]; recentVolumeKg: number;
    estimated1rm: { latest: number; previous: number | null; changePct: number | null } | null; adherence: { workoutsLast14d: number; expected: number; low: boolean } };
}
export interface PlannedExercise { exerciseId: number; name: string; muscleGroup: string; sets: number; repRange: [number, number]; targetReps: number; weightKg: number | null; reason: string; explanation: Explanation }
export interface TodayWorkout { date: string; sessionNumber: number; sessionsPerWeek: number; doneThisWeek: number; alreadyLoggedToday: boolean; name: string; focus: string[]; adaptation: "ease" | "maintain" | "push"; notes: string[]; exercises: (PlannedExercise & { previous: SessionPerf[] })[] }
export interface ExerciseSummary {
  exercise: Exercise; recentSessions: (SessionPerf & { volumeKg: number; estimated1rm: number })[]; bestWeightKg: number | null; bestReps: number | null; totalVolumeKg: number; totalSessions: number;
  record: PRecord | null; prHistory: { weightKg: number; reps: number; estimated1rm: number; achievedOn: string; previousBest: number | null }[];
}
export interface Plan { split: string; adaptation: "ease" | "maintain" | "push"; notes: string[]; sessions: { name: string; focus: string[]; exercises: PlannedExercise[] }[]; basedOn: { exercisesWithHistory: number; workoutsLast14d: number } }
