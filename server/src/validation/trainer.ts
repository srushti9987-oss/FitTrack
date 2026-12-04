import { z } from "zod";

const int = z.coerce.number().int().positive();
export const relParam = z.object({ relId: int });
export const clientParam = z.object({ clientId: int });
export const clientNoteParam = z.object({ clientId: int, noteId: int });
export const planParam = z.object({ id: int });
export const dayParam = z.object({ dayId: int });
const today = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

export const inviteSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address."), note: z.string().trim().max(300).optional() });
export const clientListQuery = z.object({ status: z.enum(["ACTIVE", "PENDING", "REVOKED", "all"]).default("all"), q: z.string().trim().max(80).optional(), attention: z.enum(["1", "0"]).optional(), today });
export const todayQuery = z.object({ today });
export const pagingQuery = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(10) });
export const noteSchema = z.object({ body: z.string().trim().min(1, "Write a note first.").max(2000) });
export const acceptSchema = z.object({ token: z.string().min(20).max(200).optional(), relId: int.optional() })
  .refine((v) => v.token || v.relId, { message: "Provide the invitation token or id." });
export const tokenQuery = z.object({ token: z.string().min(20).max(200) });

const planExercise = z.object({
  exerciseId: z.number().int().positive(), sets: z.number().int().min(1).max(20), reps: z.number().int().min(1).max(100),
  weightKg: z.number().min(0).max(1000).nullable().default(null), restSec: z.number().int().min(0).max(900).default(90), instructions: z.string().trim().max(500).default(""),
});
export const planSchema = z.object({
  name: z.string().trim().min(2, "Give the plan a name.").max(80), description: z.string().trim().max(500).default(""),
  days: z.array(z.object({ name: z.string().trim().min(1, "Name each day.").max(60), exercises: z.array(planExercise).min(1, "Add at least one exercise to each day.").max(12) })).min(1, "Add at least one day.").max(7),
});
export const assignSchema = z.object({ clientId: int });
export type PlanInput = z.infer<typeof planSchema>;
