export type Role = "user" | "trainer" | "admin";
export type Goal = "lose_fat" | "build_muscle" | "maintain" | "strength";
export type Level = "beginner" | "intermediate" | "advanced";
export type Muscle = "chest" | "back" | "legs" | "shoulders" | "arms" | "core";
export type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: { id: number; role: Role; sessionId: string; emailVerified: boolean }; } }
}
