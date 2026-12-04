export const MUSCLES = ["chest", "back", "legs", "shoulders", "arms", "core"] as const;
export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const GOALS: [string, string][] = [["lose_fat", "Lose fat"], ["build_muscle", "Build muscle"], ["strength", "Get stronger"], ["maintain", "Maintain"]];
export const ACTIVITY: [string, string][] = [["sedentary", "Sedentary (desk job)"], ["light", "Light (1-3 days/week)"], ["moderate", "Moderate (3-5 days/week)"], ["active", "Active (6-7 days/week)"], ["very_active", "Very active (physical job)"]];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace("_", " ");
