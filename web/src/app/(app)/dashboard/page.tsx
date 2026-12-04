"use client";
import Link from "next/link";
import { BarChart } from "@/components/charts";
import { Button, Card, Empty, ErrorText, Loading, PageHeader, Progress, Stat } from "@/components/ui";
import { fmt, todayLocal, useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Metrics, Profile, Summary } from "@/lib/types";

export default function Dashboard() {
  const t = todayLocal();
  const { user } = useAuth();
  const summary = useApi<Summary>(`/stats/summary?today=${t}`);
  const weekly = useApi<{ weekStart: string; volumeKg: number }[]>(`/stats/weekly?today=${t}`);
  const profile = useApi<{ profile: Profile; metrics: Metrics | null }>("/profile");
  if (summary.loading || weekly.loading || profile.loading) return <Loading />;
  if (!summary.data || !weekly.data || !profile.data) return <ErrorText>{summary.error ?? weekly.error ?? profile.error}</ErrorText>;
  const s = summary.data, target = profile.data.profile.daysPerWeek, m = profile.data.metrics;
  const pct = Math.round((s.workoutsThisWeek / target) * 100);
  return (
    <>
      <PageHeader title={`Hey ${user?.name.split(" ")[0]}`} sub={s.totalWorkouts ? `${s.totalWorkouts} workouts logged so far.` : "Log your first workout to get started."} action={<div className="flex flex-wrap gap-2"><Link href="/today"><Button>Today's workout</Button></Link><Link href="/workouts/new"><Button variant="ghost">Log workout</Button></Link></div>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat tone="accent" icon="flame" label="day streak" value={s.streak} />
        <Card><div className="text-4xl font-extrabold leading-none tracking-tight">{s.workoutsThisWeek}<span className="text-xl text-muted"> / {target}</span></div><div className="mb-3 mt-2 text-sm font-semibold text-muted">workouts this week</div><Progress value={pct} done={pct >= 100} /></Card>
        <Stat tone="blue" icon="weight" label="kg lifted in total" value={fmt(s.totalVolumeKg)} />
        <Stat tone="pop" icon="trophy" label="personal records" value={s.personalRecords} />
      </div>
      <Card className="mt-4"><h2 className="mb-2 text-lg font-bold">Weekly volume</h2><p className="mb-3 text-sm text-muted">Sets × reps × kg, last 8 weeks (week starting on the date shown).</p>
        <BarChart label="Weekly training volume" data={weekly.data.map((w) => ({ label: w.weekStart.slice(5), value: w.volumeKg }))} /></Card>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card><h2 className="mb-2 text-lg font-bold">Top personal records</h2>
          {s.topRecords.length ? s.topRecords.map((r) => <div key={r.exerciseId} className="flex justify-between border-b border-line py-2 last:border-0"><span>{r.exercise}</span><b>{r.weightKg} kg × {r.reps}</b></div>) : <Empty>No records yet.</Empty>}</Card>
        <Card><h2 className="mb-2 text-lg font-bold">Daily nutrition target</h2>
          {m ? <><div className="text-5xl font-extrabold tracking-tight text-accent">{fmt(m.calorieTarget)} <span className="text-lg text-muted">kcal</span></div>
            <p className="mt-1 text-sm text-muted">Protein {m.proteinG} g · Carbs {m.carbsG} g · Fat {m.fatG} g</p><p className="mt-2 text-sm text-muted">BMI {m.bmi} ({m.bmiCategory})</p></>
            : <><p className="text-muted">Add your age, height and weight to see BMI, BMR, TDEE and a calorie target.</p><Link href="/profile" className="mt-3 inline-block font-semibold text-accent">Complete your profile</Link></>}</Card>
      </div>
    </>
  );
}
