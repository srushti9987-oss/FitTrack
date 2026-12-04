"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonCards, cx, useToast } from "@/components/ui";
import { api, fmtDate, todayLocal, useApi } from "@/lib/api";
import { cap } from "@/lib/constants";
import type { PRecord, RecAction, TodayWorkout } from "@/lib/types";

const ACTION: Record<RecAction, { label: string; tone: "ok" | "accent" | "pop" | "blue"; ring: string }> = {
  increase: { label: "Add weight", tone: "ok", ring: "border-ok/40" },
  maintain: { label: "Hold steady", tone: "accent", ring: "border-line" },
  decrease: { label: "Ease off", tone: "pop", ring: "border-pop/40" },
  return: { label: "Welcome back", tone: "blue", ring: "border-blue/40" },
  start: { label: "First time", tone: "blue", ring: "border-line" },
};
interface Row { on: boolean; sets: string; reps: string; weightKg: string }
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

function Today({ plan, onSaved }: { plan: TodayWorkout; onSaved(): void }) {
  const router = useRouter(); const toast = useToast();
  const [rows, setRows] = useState<Row[]>(() => plan.exercises.map((e) => ({ on: true, sets: String(e.sets), reps: String(e.targetReps), weightKg: e.weightKg === null ? "" : String(e.weightKg) })));
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [showErrors, setShowErrors] = useState(false);
  const set = (i: number, k: keyof Row, v: string | boolean) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const chosen = plan.exercises.map((e, i) => ({ e, r: rows[i] })).filter((x) => x.r.on);
  const bad = (r: Row) => !(num(r.sets) >= 1 && num(r.sets) <= 20 && num(r.reps) >= 1 && num(r.reps) <= 100 && num(r.weightKg) >= 0 && num(r.weightKg) <= 1000);
  const invalid = chosen.length === 0 || chosen.some((x) => bad(x.r));

  async function save(ev: FormEvent) {
    ev.preventDefault(); if (busy) return; if (invalid) { setShowErrors(true); return; }
    setBusy(true); setError(null);
    try {
      const res = await api<{ newRecords: PRecord[] }>("/workouts", { method: "POST", body: { date: todayLocal(), title: plan.name, durationMin: null, notes: "", entries: chosen.map(({ e, r }) => ({ exerciseId: e.exerciseId, sets: Number(r.sets), reps: Number(r.reps), weightKg: Number(r.weightKg) })) } });
      toast(res.newRecords.length ? `Workout saved. New personal record${res.newRecords.length > 1 ? "s" : ""}: ${res.newRecords.map((r) => r.exercise).join(", ")}` : "Workout saved. Nice work.");
      onSaved(); router.push("/workouts");
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={save} className="grid gap-4 pb-28">
      {plan.alreadyLoggedToday && <div role="status" className="rounded-xl border border-blue/30 bg-blue/10 px-4 py-3 text-sm">You already logged a workout today. You can still log another session below.</div>}
      {plan.exercises.map((e, i) => {
        const a = ACTION[e.explanation.action]; const r = rows[i]; const s = e.explanation.supporting;
        return (
          <Card key={e.exerciseId} className={cx("transition", a.ring, !r.on && "opacity-55")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-extrabold tracking-tight">{e.name}</h2><Badge tone={a.tone}>{a.label}</Badge></div>
                <p className="mt-0.5 text-sm text-muted">{cap(e.muscleGroup)}</p>
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold text-muted"><input type="checkbox" checked={r.on} onChange={(ev) => set(i, "on", ev.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />Include</label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.1fr]">
              <div className="rounded-xl border border-line bg-raised/60 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Target today</p>
                <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight text-accent">{e.weightKg === null ? "Your pick" : `${e.weightKg} kg`}</p>
                <p className="mt-1.5 text-sm font-semibold">{e.sets} sets × {e.repRange[0]}–{e.repRange[1]} reps <span className="text-muted">(aim for {e.targetReps})</span></p>
                <div className="mt-3 border-t border-line pt-3 text-sm"><p className="text-xs font-bold uppercase tracking-wider text-muted">Last time</p>
                  {e.previous.length ? <ul className="mt-1 space-y-0.5">{e.previous.map((p) => <li key={p.date} className="flex justify-between gap-3"><span className="text-muted">{fmtDate(p.date)}</span><b>{p.sets} × {p.reps} @ {p.weightKg} kg</b></li>)}</ul> : <p className="mt-1 text-muted">No history yet.</p>}</div>
              </div>

              <fieldset disabled={!r.on} className="grid grid-cols-3 content-start gap-2" aria-label={`Log ${e.name}`}>
                {([["weightKg", "Kg", 0.5], ["reps", "Reps", 1], ["sets", "Sets", 1]] as const).map(([k, label, step]) => (
                  <label key={k} className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">{label}
                    <input type="number" inputMode="decimal" min={0} step={step} value={r[k]} onChange={(ev) => set(i, k, ev.target.value)} aria-invalid={showErrors && r.on && bad(r)}
                      className="w-full rounded-xl border border-line bg-raised px-3 py-3 text-center text-xl font-bold normal-case tracking-normal text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-danger/70" />
                  </label>))}
                <p className="col-span-3 text-xs text-muted">Log the weight and reps you did for your working sets. Prefilled from the recommendation.</p>
              </fieldset>
            </div>

            <div className="mt-4 rounded-xl bg-accent/10 px-4 py-3">
              <p className="text-sm font-bold">{e.explanation.headline}</p>
              <p className="mt-1 text-sm text-muted">{e.explanation.reason}</p>
              <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold text-blue">Data behind this</summary>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-muted sm:grid-cols-3">
                  <div><dt className="text-xs uppercase">Recent volume</dt><dd className="font-semibold text-ink">{s.recentVolumeKg} kg</dd></div>
                  <div><dt className="text-xs uppercase">Est. 1RM</dt><dd className="font-semibold text-ink">{s.estimated1rm ? `${s.estimated1rm.latest} kg${s.estimated1rm.changePct !== null ? ` (${s.estimated1rm.changePct > 0 ? "+" : ""}${s.estimated1rm.changePct}%)` : ""}` : "—"}</dd></div>
                  <div><dt className="text-xs uppercase">Days since last</dt><dd className="font-semibold text-ink">{s.daysSinceLast ?? "—"}</dd></div>
                  <div><dt className="text-xs uppercase">Sessions, last 14 days</dt><dd className="font-semibold text-ink">{s.adherence.workoutsLast14d} of {s.adherence.expected}</dd></div>
                  <div><dt className="text-xs uppercase">Rep range</dt><dd className="font-semibold text-ink">{s.repRange[0]}–{s.repRange[1]}</dd></div>
                </dl>
              </details>
            </div>
          </Card>);
      })}

      <div className="fixed inset-x-0 bottom-[60px] z-20 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur md:bottom-0 md:left-[260px]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p role={error ? "alert" : undefined} className={cx("text-sm", error ? "font-medium text-danger" : "text-muted")}>{error ?? (invalid ? (chosen.length ? "Enter a weight for each exercise you include." : "Include at least one exercise.") : `${chosen.length} exercise${chosen.length > 1 ? "s" : ""} ready to log.`)}</p>
          <Button disabled={busy} aria-busy={busy} className="min-w-[180px]">{busy ? "Saving…" : "Save today's workout"}</Button>
        </div>
      </div>
    </form>
  );
}

export default function TodayPage() {
  const [key, setKey] = useState(0);
  const { data, loading, error } = useApi<TodayWorkout>(`/plan/today?today=${todayLocal()}&k=${key}`);
  useEffect(() => { document.title = "Today's workout · FitTrack"; }, []);
  if (loading) return <><PageHeader title="Today's workout" /><SkeletonCards n={3} /></>;
  if (!data) return <><PageHeader title="Today's workout" /><ErrorState message={error} onRetry={() => setKey((k) => k + 1)} /></>;
  if (!data.exercises.length) return <><PageHeader title="Today's workout" /><EmptyState icon="grid" title="No exercises match your setup" text="Your equipment setting filtered everything out for this session. Update your profile to continue." action={<Link href="/profile"><Button>Open profile</Button></Link>} /></>;
  const tone = { ease: "pop", maintain: "accent", push: "ok" } as const; const label = { ease: "Eased volume", maintain: "Steady progress", push: "Pushing harder" } as const;
  return (
    <>
      <PageHeader title="Today's workout" sub={`Session ${data.sessionNumber} of ${data.sessionsPerWeek} this week · ${data.name} · ${data.focus.map(cap).join(", ")}`} action={<Badge tone={tone[data.adaptation]}>{label[data.adaptation]}</Badge>} />
      <p className="-mt-3 mb-5 flex items-start gap-2 text-sm text-muted"><Icon name="sparkle" className="mt-0.5 h-4 w-4 shrink-0 text-blue" /><span>{data.notes[data.notes.length - 1]} Every number below is calculated from what you have logged; nothing is guessed. <Link href="/plan" className="font-semibold text-accent">See the full plan</Link></span></p>
      <Today plan={data} onSaved={() => setKey((k) => k + 1)} />
    </>
  );
}
