"use client";
import Link from "next/link";
import { Pct } from "@/components/trainer/Bits";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonCards, Stat } from "@/components/ui";
import { fmtDate, fmtDateTime, useApi } from "@/lib/api";
import type { Overview } from "@/lib/trainer-types";

export default function TrainerHome() {
  const { data, error, loading, reload } = useApi<Overview>("/trainer/overview");
  const actions = <div className="flex gap-2"><Link href="/trainer/plans/new"><Button variant="ghost">Create plan</Button></Link><Link href="/trainer/clients?invite=1"><Button>Invite client</Button></Link></div>;
  if (loading) return <><PageHeader title="Your clients" /><SkeletonCards n={3} /></>;
  if (error || !data) return <><PageHeader title="Your clients" /><ErrorState message={error} onRetry={reload} /></>;
  if (!data.totalClients && !data.pendingInvites) return (<><PageHeader title="Your clients" sub="Everything about your clients' training, in one place." />
    <EmptyState icon="users" title="Invite your first client" text="Clients accept by email. Once connected you can assign plans, follow their training and message them." action={<Link href="/trainer/clients?invite=1"><Button>Invite client</Button></Link>} /></>);
  return (
    <>
      <PageHeader title="Your clients" sub="Who needs you today, and how everyone is tracking." action={actions} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat tone="accent" icon="users" label="active clients" value={data.totalClients} hint={data.pendingInvites ? `${data.pendingInvites} invite(s) pending` : undefined} />
        <Stat tone={data.needingAttention.count ? "pop" : "plain"} icon="alert" label="need attention" value={data.needingAttention.count} />
        <Card><Pct label="Workout adherence (avg)" value={data.avgWorkoutAdherencePct} /></Card>
        <Card><Pct label="Nutrition adherence (avg)" value={data.avgNutritionAdherencePct} /></Card>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-3 text-lg font-extrabold">Needs attention</h2>
          {data.needingAttention.items.length ? data.needingAttention.items.map((c) => (
            <Link key={c.relId} href={`/trainer/clients/${c.clientId}`} className="flex items-center gap-3 border-b border-line py-3 last:border-0 hover:text-accent">
              <Avatar name={c.name ?? c.email} /><div className="min-w-0"><div className="truncate font-bold">{c.name}</div><div className="text-sm text-pop">{c.attentionReasons.join(" · ")}</div></div></Link>))
            : <p className="py-4 text-muted">Nobody needs attention right now.</p>}</Card>
        <Card><h2 className="mb-3 text-lg font-extrabold">Upcoming sessions</h2>
          {data.upcomingSessions.length ? data.upcomingSessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-0"><div><div className="font-bold">{s.title}</div><div className="text-sm text-muted">{s.client} · {s.durationMin} min</div></div><Badge tone="blue">{fmtDateTime(s.startsAt)}</Badge></div>))
            : <p className="py-4 text-muted">No sessions scheduled.</p>}</Card>
        <Card className="lg:col-span-2"><h2 className="mb-3 text-lg font-extrabold">Recent activity</h2>
          {data.recentActivity.length ? data.recentActivity.map((a) => (
            <div key={a.id} className="flex justify-between gap-3 border-b border-line py-2.5 last:border-0"><span><Link href={`/trainer/clients/${a.clientId}`} className="font-bold hover:text-accent">{a.client}</Link> logged <span className="text-muted">{a.title}</span></span><span className="shrink-0 text-sm text-muted">{fmtDate(a.date)}</span></div>))
            : <p className="py-4 text-muted">No client workouts logged yet.</p>}</Card>
      </div>
    </>
  );
}
