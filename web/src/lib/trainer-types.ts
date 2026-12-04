export interface ClientRow {
  relId: number; status: "PENDING" | "ACTIVE" | "REVOKED"; clientId: number | null; name: string | null; email: string; goal: string | null;
  lastWorkoutDate: string | null; workoutsLast14d: number; plannedPerWeek: number | null; workoutAdherencePct: number | null; nutritionAdherencePct: number | null;
  needsAttention: boolean; attentionReasons: string[];
}
export interface Overview {
  totalClients: number; pendingInvites: number; needingAttention: { count: number; items: ClientRow[] };
  upcomingSessions: { id: number; title: string; startsAt: string; durationMin: number; client: string }[];
  recentActivity: { id: number; clientId: number; client: string; title: string; date: string }[];
  avgWorkoutAdherencePct: number | null; avgNutritionAdherencePct: number | null;
}
export interface PlanExercise { exerciseId: number; name?: string; muscleGroup?: string; sets: number; reps: number; weightKg: number | null; restSec: number; instructions: string }
export interface PlanDay { id?: number; name: string; exercises: PlanExercise[]; timesCompleted?: number; lastCompletedOn?: string | null; completedThisWeek?: boolean }
export interface TrainerPlan { id: number; name: string; description: string; clientId: number | null; trainer?: string; days: PlanDay[] }
