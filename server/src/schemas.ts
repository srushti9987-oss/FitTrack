import { z } from "zod";

const level = z.enum(["beginner", "intermediate", "advanced"]);
const muscle = z.enum(["chest", "back", "legs", "shoulders", "arms", "core"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.");
const id = z.coerce.number().int().positive();
export const paging = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(10) };

const DISPOSABLE = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com", "throwawaymail.com", "sharklasers.com", "getnada.com", "dispostable.com", "maildrop.cc"]);
const COMMON_PASSWORDS = new Set(["password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop", "iloveyou", "admin123", "letmein1", "welcome1", "abc12345", "11111111"]);

export const nameField = z.string().trim()
  .min(2, "Enter your full name.").max(60, "Name is too long.")
  .regex(/^\p{L}[\p{L} .'-]*$/u, "Name can only contain letters, spaces, dots, hyphens and apostrophes.")
  .refine((v) => (v.match(/\p{L}/gu) ?? []).length >= 2, "Enter your full name.");

export const emailField = z.string().trim().toLowerCase().max(120)
  .regex(/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/, "Enter a valid email address.")
  .refine((v) => !v.includes(".."), "Enter a valid email address.")
  .refine((v) => !DISPOSABLE.has(v.split("@")[1]), "Disposable email addresses are not allowed.");

export const passwordField = z.string()
  .min(8, "Password must be at least 8 characters.").max(100, "Password is too long.")
  .refine((v) => /[a-z]/.test(v), "Password needs a lowercase letter.")
  .refine((v) => /[A-Z]/.test(v), "Password needs an uppercase letter.")
  .refine((v) => /\d/.test(v), "Password needs a number.")
  .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), "That password is too common. Choose another.");

export const registerSchema = z.object({ name: nameField, email: emailField, password: passwordField, confirmPassword: z.string({ required_error: "Confirm your password." }), accountType: z.enum(["user", "trainer"]).default("user") })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });
export const tokenSchema = z.object({ token: z.string().min(20, "This link is not valid.").max(200) });
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email.") });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password: passwordField, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1, "Enter your current password."), newPassword: passwordField });
export const changeEmailSchema = z.object({ newEmail: emailField, password: z.string().min(1, "Enter your password.") });
export const passwordOnlySchema = z.object({ password: z.string().min(1, "Enter your password.") });
export const sessionIdParam = z.object({ id: z.string().uuid() });
export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email."), password: z.string().min(1, "Enter your password.") });

export const profileSchema = z.object({
  age: z.number().int().min(13).max(100).nullable().optional(),
  sex: z.enum(["male", "female"]).nullable().optional(),
  heightCm: z.number().min(100).max(250).nullable().optional(),
  weightKg: z.number().min(30).max(300).nullable().optional(),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]).optional(),
  goal: z.enum(["lose_fat", "build_muscle", "maintain", "strength"]).optional(),
  experience: level.optional(),
  daysPerWeek: z.number().int().min(1).max(6).optional(),
  sessionMinutes: z.number().int().min(20).max(180).optional(),
  diet: z.enum(["any", "vegetarian", "eggetarian", "vegan"]).optional(),
  allergies: z.string().trim().max(200).optional(),
  mealsPerDay: z.number().int().min(2).max(6).optional(),
  budgetInrPerDay: z.number().int().min(50).max(5000).nullable().optional(),
  cookMinutes: z.number().int().min(5).max(240).nullable().optional(),
  equipment: z.enum(["full_gym", "home_dumbbells", "bodyweight"]).optional(),
  onboarded: z.boolean().optional(),
});

export const exerciseSchema = z.object({
  name: z.string().trim().min(2).max(80), muscleGroup: muscle, equipment: z.string().trim().min(2).max(40), difficulty: level, isCompound: z.boolean(),
});
export const exerciseQuery = z.object({ q: z.string().trim().max(60).optional(), muscleGroup: muscle.optional(), difficulty: level.optional(), equipment: z.string().max(40).optional(), ...paging });

export const workoutSchema = z.object({
  date, title: z.string().trim().min(1, "Give the workout a title.").max(80),
  durationMin: z.number().int().min(1).max(600).nullable().optional(),
  notes: z.string().trim().max(500).default(""),
  planDayId: z.number().int().positive().nullable().optional(),
  entries: z.array(z.object({ exerciseId: z.number().int().positive(), sets: z.number().int().min(1).max(20), reps: z.number().int().min(1).max(100), weightKg: z.number().min(0).max(1000) })).min(1, "Add at least one exercise.").max(30),
});
export const workoutQuery = z.object({ q: z.string().trim().max(60).optional(), exerciseId: id.optional(), from: date.optional(), to: date.optional(), ...paging });

export const goalSchema = z.object({ exerciseId: z.number().int().positive(), targetKg: z.number().positive().max(1000) });
export const idParam = z.object({ id });
export const todayQuery = z.object({ today: date.optional() });
export const roleSchema = z.object({ role: z.enum(["user", "trainer", "admin"]) });
export const pageQuery = z.object(paging);
