// Mirrors the server rules (server/src/schemas.ts) so users get instant feedback. The server stays the source of truth.
export const nameError = (v: string): string | null => {
  const s = v.trim();
  if (s.length < 2) return "Enter your full name.";
  if (!/^\p{L}[\p{L} .'-]*$/u.test(s)) return "Use letters only (spaces, dots, hyphens and apostrophes are fine).";
  if ((s.match(/\p{L}/gu) ?? []).length < 2) return "Enter your full name.";
  return null;
};
export const emailError = (v: string): string | null => {
  const s = v.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) || s.includes("..")) return "Enter a valid email address.";
  return null;
};
export const passwordRules = (v: string) => [
  { label: "At least 8 characters", ok: v.length >= 8 },
  { label: "An uppercase letter", ok: /[A-Z]/.test(v) },
  { label: "A lowercase letter", ok: /[a-z]/.test(v) },
  { label: "A number", ok: /\d/.test(v) },
];
