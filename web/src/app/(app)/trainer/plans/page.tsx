"use client";
import Link from "next/link";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonCards } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { TrainerPlan } from "@/lib/trainer-types";

export default function Plans() {
  const { data, error, loading, reload } = useApi<{ items: TrainerPlan[] }>("/trainer/plans");
  const add = <Link href="/trainer/plans/new"><Button>New plan</Button></Link>;
  return (<>
    <PageHeader title="Plans" sub="Reusable templates. Assign one to a client from their page." action={add} />
    {loading ? <SkeletonCards /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : !data.items.length
      ? <EmptyState icon="clipboard" title="No plan templates yet" text="Build a template once and assign it to any client." action={add} />
      : <div className="grid gap-4 md:grid-cols-2">{data.items.map((p) => (
        <Link key={p.id} href={`/trainer/plans/${p.id}`}><Card className="ft-in h-full transition hover:border-accent/50"><h2 className="text-xl font-extrabold">{p.name}</h2><p className="mt-1 line-clamp-2 text-sm text-muted">{p.description || "No description"}</p>
          <div className="mt-3 flex flex-wrap gap-2">{p.days.map((d, i) => <Badge key={i} tone="accent">{d.name} · {d.exercises.length}</Badge>)}</div></Card></Link>))}</div>}
  </>);
}
