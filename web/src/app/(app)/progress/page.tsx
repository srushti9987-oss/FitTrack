"use client";
import { useEffect, useState } from "react";
import { LineChart } from "@/components/charts";
import { Card, Empty, ErrorText, Loading, PageHeader, Select } from "@/components/ui";
import { fmt, fmtDate, todayLocal, useApi } from "@/lib/api";
import { cap } from "@/lib/constants";
import type { ExerciseSummary, PRecord } from "@/lib/types";

export default function ProgressPage() {
  const records = useApi<PRecord[]>("/records");
  const muscles = useApi<{ muscleGroup: string; volumeKg: number }[]>(`/stats/muscles?today=${todayLocal()}`);
  const [sel, setSel] = useState<string>("");
  useEffect(() => { if (!sel && records.data?.length) setSel(String(records.data[0].exerciseId)); }, [records.data, sel]);
  const progress = useApi<{ date: string; estimated1rm: number }[]>(sel ? `/stats/progress/${sel}` : null);
  const detail = useApi<ExerciseSummary>(sel ? `/stats/exercise/${sel}` : null);
  if (records.loading) return <Loading />;
  if (!records.data) return <ErrorText>{records.error}</ErrorText>;
  if (!records.data.length) return (<><PageHeader title="Progress" /><Card><Empty>Log a few workouts and your charts and records will appear here.</Empty></Card></>);
  const total = Math.max(1, ...(muscles.data?.map((m) => m.volumeKg) ?? [1]));
  return (
    <>
      <PageHeader title="Progress" sub="Strength trends and personal records." />
      <Card className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Estimated 1-rep max</h2>
          <Select className="max-w-xs" value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Exercise">{records.data.map((r) => <option key={r.exerciseId} value={r.exerciseId}>{r.exercise}</option>)}</Select></div>
        {progress.data && <LineChart label="Estimated one rep max over time" data={progress.data.map((p) => ({ label: p.date.slice(5), value: p.estimated1rm }))} />}
      </Card>
      {detail.data && (
        <Card className="mb-4">
          <h2 className="mb-3 text-lg font-bold">{detail.data.exercise.name}: your numbers</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([["Best weight", detail.data.bestWeightKg === null ? "—" : `${detail.data.bestWeightKg} kg`], ["Best reps", detail.data.bestReps ?? "—"], ["Est. 1RM", detail.data.record ? `${detail.data.record.estimated1rm} kg` : "—"], ["Total volume", `${fmt(detail.data.totalVolumeKg)} kg`]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line bg-raised/60 p-3"><dt className="text-xs font-bold uppercase tracking-wider text-muted">{k}</dt><dd className="mt-1 text-2xl font-extrabold tracking-tight">{v}</dd></div>))}
          </dl>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div><h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Recent sessions</h3>
              {detail.data.recentSessions.slice(0, 6).map((x) => <div key={x.date} className="flex justify-between gap-2 border-b border-line py-1.5 text-sm last:border-0"><span className="text-muted">{fmtDate(x.date)}</span><b>{x.sets} × {x.reps} @ {x.weightKg} kg</b></div>)}</div>
            <div><h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">PR history</h3>
              {detail.data.prHistory.length ? [...detail.data.prHistory].reverse().slice(0, 6).map((x) => <div key={x.achievedOn + x.estimated1rm} className="flex justify-between gap-2 border-b border-line py-1.5 text-sm last:border-0"><span className="text-muted">{fmtDate(x.achievedOn)}</span><b>{x.weightKg} kg × {x.reps} <span className="font-normal text-ok">→ {x.estimated1rm} kg 1RM</span></b></div>) : <p className="text-sm text-muted">No records yet.</p>}</div>
          </div>
        </Card>)}
      <div className="grid gap-4 md:grid-cols-2">
        <Card><h2 className="mb-3 text-lg font-bold">Personal records</h2>
          {records.data.map((r) => <div key={r.exerciseId} className="flex justify-between gap-2 border-b border-line py-2 last:border-0"><div><div className="font-semibold">{r.exercise}</div><div className="text-xs text-muted">{r.achievedOn}</div></div><div className="text-right"><b>{r.weightKg} kg × {r.reps}</b><div className="text-xs text-muted">est. 1RM {r.estimated1rm} kg</div></div></div>)}</Card>
        <Card><h2 className="mb-1 text-lg font-bold">Volume by muscle</h2><p className="mb-3 text-sm text-muted">Last 30 days</p>
          {muscles.data?.length ? muscles.data.map((m) => <div key={m.muscleGroup} className="mb-3"><div className="mb-1 flex justify-between text-sm"><span>{cap(m.muscleGroup)}</span><span className="text-muted">{fmt(m.volumeKg)} kg</span></div><div className="h-2.5 rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${(m.volumeKg / total) * 100}%` }} /></div></div>) : <Empty>No training in the last 30 days.</Empty>}</Card>
      </div>
    </>
  );
}
