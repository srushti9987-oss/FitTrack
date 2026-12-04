import { z } from "zod";

const int = z.coerce.number().int().positive();
export const idParam = z.object({ id: int });
export const conversationQuery = z.object({ q: z.string().trim().max(80).optional() });
export const openConversation = z.object({ withUserId: z.number().int().positive() });
export const messagesQuery = z.object({ conversationId: int, before: int.optional(), limit: z.coerce.number().int().min(1).max(50).default(30) });
export const sendMessage = z.object({ conversationId: z.number().int().positive(), body: z.string().trim().min(1, "Write a message first.").max(2000, "Messages can be up to 2000 characters.") });
export const notificationsQuery = z.object({ unread: z.enum(["1", "0"]).optional() });

const https = z.string().trim().url().refine((u) => u.startsWith("https://"), "Meeting links must start with https://");
export const createSession = z.object({
  clientId: z.number().int().positive(), title: z.string().trim().min(2, "Give the session a title.").max(100),
  startsAt: z.string().datetime({ offset: true, message: "Choose a valid date and time." }), durationMin: z.number().int().min(10).max(240),
  agenda: z.string().trim().max(1000).default(""), joinUrl: https.optional(),
});
export const sessionsQuery = z.object({ scope: z.enum(["upcoming", "past", "all"]).default("upcoming"), clientId: int.optional() });
export const patchSession = z.object({
  title: z.string().trim().min(2).max(100).optional(), startsAt: z.string().datetime({ offset: true }).optional(), durationMin: z.number().int().min(10).max(240).optional(),
  agenda: z.string().trim().max(1000).optional(), status: z.enum(["CANCELLED", "COMPLETED"]).optional(), joinUrl: https.optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update.");
const f = z.string().trim().max(4000).default("");
export const notesSchema = z.object({ discussion: f, exercises: f, observations: f, followUp: f, nextFocus: f });
