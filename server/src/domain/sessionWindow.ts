export const JOIN_EARLY_MS = 10 * 60_000;
/** Join is open from 10 minutes before start until the session ends, for SCHEDULED sessions only. */
export function canJoin(s: { status: string; startsAt: Date; durationMin: number }, now = new Date()): boolean {
  if (s.status !== "SCHEDULED") return false;
  const start = s.startsAt.getTime();
  return now.getTime() >= start - JOIN_EARLY_MS && now.getTime() <= start + s.durationMin * 60_000;
}
