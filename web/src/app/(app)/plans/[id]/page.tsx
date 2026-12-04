"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge, Button, Card, ErrorState, PageHeader, SkeletonCards } from "@/components/ui";
import { fmtDate, todayLocal, useApi } from "@/lib/api";
import type { TrainerPlan } from "@/lib/trainer-types";

export default function AssignedPlan() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<TrainerPlan>(`/plans/assigned/${id}?today=${todayLocal()}`);
  if (loading) return <SkeletonCards />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  return (<>
    <PageHeader title={data.name} sub={`${data.trainer ? `From ${data.trainer}. ` : ""}${data.description}`} />
    <div className="grid gap-4">{data.days.map((d) => (
      <Card key={d.id} className="ft-in"><div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-extrabold">{d.name}</h2><div className="mt-1 flex gap-2">{d.completedThisWeek ? <Badge tone="ok">Done this week</Badge> : <Badge>Not done this week</Badge>}{d.lastCompletedOn && <Badge tone="blue">Last: {fmtDate(d.lastCompletedOn)}</Badge>}</div></div>
        <Link href={`/workouts/new?planDayId=${d.id}`}><Button>Log this workout</Button></Link></div>
        {d.exercises.map((e, i) => <div key={i} className="border-t border-line py-3"><div className="flex flex-wrap justify-between gap-2"><b>{e.name}</b><span className="text-muted">{e.sets} × {e.reps}{e.weightKg != null ? ` @ ${e.weightKg} kg` : ""} · rest {e.restSec}s</span></div>{e.instructions && <p className="mt-1 text-sm text-muted">{e.instructions}</p>}</div>)}
      </Card>))}</div></>);
}
