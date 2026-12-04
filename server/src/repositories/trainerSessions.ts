import type { Queryable } from "../db";

const iso = (v: unknown) => new Date(v as string).toISOString();
export const sessionRow = (r: any) => ({
  id: r.id as number, trainerId: r.trainer_id as number, clientId: r.client_id as number, title: r.title as string, startsAt: iso(r.starts_at), startsAtDate: new Date(r.starts_at) as Date,
  durationMin: r.duration_min as number, status: r.status as string, agenda: r.agenda as string, joinUrl: (r.join_url ?? null) as string | null, videoProvider: r.video_provider as string,
  trainerName: r.trainer_name as string, clientName: r.client_name as string,
});
const SEL = `SELECT s.*, t.name AS trainer_name, c.name AS client_name FROM trainer_sessions s JOIN users t ON t.id = s.trainer_id JOIN users c ON c.id = s.client_id`;

export const sessionsRepo2 = {
  insert: async (db: Queryable, s: { trainerId: number; clientId: number; title: string; startsAt: string; durationMin: number; agenda: string; provider: string; joinUrl: string }) =>
    (await db.query("INSERT INTO trainer_sessions (trainer_id, client_id, title, starts_at, duration_min, agenda, video_provider, join_url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [s.trainerId, s.clientId, s.title, s.startsAt, s.durationMin, s.agenda, s.provider, s.joinUrl])).rows[0].id as number,
  get: async (db: Queryable, id: number) => { const r = (await db.query(`${SEL} WHERE s.id = $1`, [id])).rows[0]; return r ? sessionRow(r) : undefined; },
  listFor: async (db: Queryable, userId: number, f: { scope: string; clientId?: number }) => {
    const where = ["(s.trainer_id = $1 OR s.client_id = $1)"]; const p: unknown[] = [userId];
    if (f.clientId) { p.push(f.clientId); where.push(`(s.client_id = $${p.length} OR s.trainer_id = $${p.length})`); }
    const rows = (await db.query(`${SEL} WHERE ${where.join(" AND ")} ORDER BY s.starts_at DESC LIMIT 200`, p)).rows.map(sessionRow);
    // upcoming = scheduled and not yet finished; everything else is history
    const live = (s: ReturnType<typeof sessionRow>) => s.status === "SCHEDULED" && s.startsAtDate.getTime() + s.durationMin * 60_000 > Date.now();
    if (f.scope === "upcoming") return rows.filter(live).reverse();
    if (f.scope === "past") return rows.filter((s) => !live(s));
    return rows;
  },
  update: (db: Queryable, id: number, p: { title: string; startsAt: string; durationMin: number; agenda: string; status: string; joinUrl: string | null; provider: string }) =>
    db.query("UPDATE trainer_sessions SET title=$2, starts_at=$3, duration_min=$4, agenda=$5, status=$6, join_url=$7, video_provider=$8 WHERE id=$1", [id, p.title, p.startsAt, p.durationMin, p.agenda, p.status, p.joinUrl, p.provider]),
  notes: async (db: Queryable, id: number) => (await db.query("SELECT discussion, exercises, observations, follow_up, next_focus, updated_at FROM session_notes WHERE session_id = $1", [id])).rows[0],
  upsertNotes: async (db: Queryable, id: number, trainerId: number, n: Record<string, string>) => {
    const ex = (await db.query("SELECT 1 FROM session_notes WHERE session_id = $1", [id])).rowCount;
    const v = [id, n.discussion, n.exercises, n.observations, n.followUp, n.nextFocus];
    if (ex) await db.query("UPDATE session_notes SET discussion=$2, exercises=$3, observations=$4, follow_up=$5, next_focus=$6, updated_at=now() WHERE session_id=$1", v);
    else await db.query("INSERT INTO session_notes (session_id, discussion, exercises, observations, follow_up, next_focus, trainer_id) VALUES ($1,$2,$3,$4,$5,$6,$7)", [...v, trainerId]);
  },
  startingSoon: async (db: Queryable, userId: number, minutes: number) =>
    (await db.query(`${SEL} WHERE (s.trainer_id = $1 OR s.client_id = $1) AND s.status = 'SCHEDULED' AND s.starts_at > now() AND s.starts_at <= now() + ($2 || ' minutes')::interval`, [userId, String(minutes)])).rows.map(sessionRow),
};
