"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, ErrorText, Loading, PageHeader } from "@/components/ui";
import { todayLocal, useApi } from "@/lib/api";
import { cap } from "@/lib/constants";
import type { Plan } from "@/lib/types";

const TONE = { ease: "pop", maintain: "accent", push: "ok" } as const;
const LABEL = { ease: "Eased volume", maintain: "Steady progress", push: "Pushing harder" } as const;

export default function PlanPage() {
  const { data: plan, loading, error } = useApi<Plan>(`/plan?today=${todayLocal()}`);
  const router = useRouter();
  if (loading) return <Loading />;
  if (!plan) return <ErrorText>{error}</ErrorText>;
  const start = (i: number) => {
    const s = plan.sessions[i];
    sessionStorage.setItem("ft-prefill", JSON.stringify({ title: s.name, entries: s.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, reps: e.targetReps, weightKg: e.weightKg ?? 0 })) }));
    router.push("/workouts/new");
  };
  return (
    <>
      <PageHeader title="My plan" sub={plan.split} action={<Badge tone={TONE[plan.adaptation]}>{LABEL[plan.adaptation]}</Badge>} />
      <Card className="mb-4"><ul className="list-disc space-y-1 pl-5 text-muted">{plan.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <p className="mt-3 text-sm text-muted">Built from your profile and {plan.basedOn.exercisesWithHistory} exercises you have logged. <Link href="/profile" className="font-semibold text-accent">Change your goal or schedule</Link></p></Card>
      <div className="grid gap-4 md:grid-cols-2">
        {plan.sessions.map((s, i) => (
          <Card key={i}>
            <div className="mb-3 flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Day {i + 1}: {s.name}</h2><p className="text-sm text-muted">{s.focus.map(cap).join(", ")}</p></div><Button variant="ghost" onClick={() => start(i)}>Start</Button></div>
            {s.exercises.map((e) => (
              <details key={e.exerciseId} className="border-t border-line py-2">
                <summary className="flex cursor-pointer items-center justify-between gap-2"><span className="font-semibold">{e.name}</span>
                  <span className="text-sm text-muted">{e.sets} × {e.repRange[0]}-{e.repRange[1]}{e.weightKg !== null ? ` @ ${e.weightKg} kg` : ""}</span></summary>
                <p className="mt-1 text-sm text-muted">{e.reason}</p>
              </details>
            ))}
          </Card>
        ))}
      </div>
    </>
  );
}
