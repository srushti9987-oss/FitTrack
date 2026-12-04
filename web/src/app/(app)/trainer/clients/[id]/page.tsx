"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Pct, goalLabel } from "@/components/trainer/Bits";
import { LineChart } from "@/components/charts";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, ErrorText, Modal, PageHeader, Pager, Select, SkeletonCards, Stat, Tabs, Textarea, useToast } from "@/components/ui";
import { ApiError, del, fmt, fmtDate, post, useApi } from "@/lib/api";
import type { TrainerPlan } from "@/lib/trainer-types";
import type { Metrics, Profile, Workout, PRecord } from "@/lib/types";

type Tab = "overview" | "training" | "nutrition" | "progress" | "messages" | "sessions" | "notes";
interface Detail { clientId: number; name: string; email: string; activeSince: string; profile: Profile; metrics: Metrics | null }

function Section<T>({ path, children }: { path: string; children(d: T): React.ReactNode }) {
  const { data, error, loading, reload } = useApi<T>(path);
  if (loading) return <SkeletonCards n={2} />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  return <>{children(data)}</>;
}

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [page, setPage] = useState(1);
  const [assign, setAssign] = useState(false); const [tplId, setTplId] = useState("");
  const detail = useApi<Detail>(`/trainer/clients/${id}`);
  const tpls = useApi<{ items: TrainerPlan[] }>(assign ? "/trainer/plans" : null);
  const plans = useApi<{ items: TrainerPlan[] }>(tab === "overview" ? `/trainer/clients/${id}/plans` : null);
  const notes = useApi<{ items: { id: number; body: string; createdAt: string }[] }>(tab === "notes" ? `/trainer/clients/${id}/notes` : null);
  const [note, setNote] = useState(""); const [noteErr, setNoteErr] = useState<string | null>(null);

  if (detail.loading) return <SkeletonCards n={3} />;
  if (detail.error || !detail.data) return <ErrorState message={detail.error === "Client not found." ? "This client is not connected to you." : detail.error} onRetry={detail.reload} />;
  const d = detail.data, m = d.metrics;

  const doAssign = async () => { try { await post(`/trainer/plans/${tplId}/assign`, { clientId: Number(id) }); toast("Plan assigned. They have been notified."); setAssign(false); plans.reload(); } catch (e) { toast((e as Error).message, "danger"); } };
  const addNote = async () => { try { await post(`/trainer/clients/${id}/notes`, { body: note }); setNote(""); setNoteErr(null); toast("Note saved."); notes.reload(); } catch (e) { setNoteErr(e instanceof ApiError ? e.message : "Could not save."); } };

  return (
    <>
      <Link href="/trainer/clients" className="mb-4 inline-block text-sm font-semibold text-muted hover:text-ink">← All clients</Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4"><Avatar name={d.name} size="h-14 w-14 text-xl" /><div><h1 className="text-3xl font-extrabold md:text-4xl">{d.name}</h1><div className="mt-1 flex flex-wrap gap-2"><Badge tone="accent">{goalLabel(d.profile.goal)}</Badge><Badge>{d.profile.experience}</Badge><Badge>{d.profile.daysPerWeek} days/week</Badge></div></div></div>
        <Button onClick={() => setAssign(true)}>Assign plan</Button>
      </div>
      <Tabs<Tab> label="Client sections" value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[{ id: "overview", label: "Overview" }, { id: "training", label: "Training" }, { id: "nutrition", label: "Nutrition" }, { id: "progress", label: "Progress" }, { id: "messages", label: "Messages" }, { id: "sessions", label: "Sessions" }, { id: "notes", label: "Notes" }]} />

      {tab === "overview" && <div className="grid gap-4 md:grid-cols-2">
        <Card><h2 className="mb-3 text-lg font-extrabold">Profile</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm"><dt className="text-muted">Email</dt><dd className="truncate">{d.email}</dd><dt className="text-muted">Connected since</dt><dd>{fmtDate(d.activeSince)}</dd>
            <dt className="text-muted">Age / sex</dt><dd>{d.profile.age ?? "—"} / {d.profile.sex ?? "—"}</dd><dt className="text-muted">Height / weight</dt><dd>{d.profile.heightCm ?? "—"} cm / {d.profile.weightKg ?? "—"} kg</dd></dl></Card>
        <Card><h2 className="mb-3 text-lg font-extrabold">Daily targets</h2>{m ? <><div className="text-4xl font-extrabold text-accent">{fmt(m.calorieTarget)} <span className="text-base text-muted">kcal</span></div><p className="mt-1 text-sm text-muted">Protein {m.proteinG} g · Carbs {m.carbsG} g · Fat {m.fatG} g · BMI {m.bmi}</p></> : <p className="text-muted">The client has not completed age, sex, height and weight yet.</p>}</Card>
        <Card className="md:col-span-2"><h2 className="mb-3 text-lg font-extrabold">Assigned plans</h2>
          {plans.loading ? <SkeletonCards n={1} /> : plans.data?.items.length ? plans.data.items.map((p) => (
            <div key={p.id} className="border-b border-line py-3 last:border-0"><div className="font-bold">{p.name}</div>
              <div className="mt-2 flex flex-wrap gap-2">{p.days.map((day) => <Badge key={day.id} tone={day.completedThisWeek ? "ok" : "muted"}>{day.name}{day.completedThisWeek ? " ✓ this week" : ""}</Badge>)}</div></div>))
            : <p className="text-muted">No plan assigned yet.</p>}</Card>
      </div>}

      {tab === "training" && <Section<{ items: Workout[]; page: number; pages: number }> path={`/trainer/clients/${id}/workouts?page=${page}`}>{(w) => !w.items.length ? <EmptyState icon="log" title="No workouts yet" text="Workouts appear here as soon as your client logs them." /> : <>
        <div className="grid gap-3">{w.items.map((x) => <Card key={x.id}><div className="mb-2 flex justify-between"><b>{x.title}</b><span className="text-sm text-muted">{fmtDate(x.date)}</span></div>
          {x.entries.map((e, i) => <div key={i} className="flex justify-between border-t border-line py-1.5 text-sm"><span>{e.exercise}</span><span className="text-muted">{e.sets} × {e.reps} @ {e.weightKg} kg</span></div>)}</Card>)}</div>
        <Pager page={w.page} pages={w.pages} onChange={setPage} /></>}</Section>}

      {tab === "nutrition" && <Section<{ target: { calories: number; proteinG: number } | null; days: { date: string; calories: number; proteinG: number }[]; adherencePct: number | null }> path={`/trainer/clients/${id}/nutrition`}>{(n) => <>
        <div className="mb-4 grid gap-4 sm:grid-cols-2"><Card><Pct label="Adherence (last 7 days, logged days within 80–115% of target)" value={n.adherencePct} /></Card><Card><div className="text-sm text-muted">Calorie target</div><div className="text-3xl font-extrabold">{n.target ? `${fmt(n.target.calories)} kcal` : "Not available"}</div></Card></div>
        {!n.days.length ? <EmptyState icon="apple" title="No nutrition logged" text="Days appear once your client logs meals." /> : <Card><h2 className="mb-3 text-lg font-extrabold">Last 14 days</h2>
          {n.days.map((x) => <div key={x.date} className="flex justify-between border-b border-line py-2 last:border-0"><span>{fmtDate(x.date)}</span><span><b>{fmt(Math.round(x.calories))}</b> kcal · {Math.round(x.proteinG)} g protein</span></div>)}</Card>}</>}</Section>}

      {tab === "progress" && <Section<{ weights: { date: string; weightKg: number }[]; records: PRecord[]; strength: { exerciseId: number; exercise: string; series: { date: string; e1rm: number }[] }[] }> path={`/trainer/clients/${id}/progress`}>{(p) => <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-3"><Stat tone="accent" icon="trophy" label="personal records" value={p.records.length} /><Stat label="latest weight" value={p.weights.length ? `${p.weights[p.weights.length - 1].weightKg} kg` : "—"} /></div>
        <Card><h2 className="mb-3 text-lg font-extrabold">Body weight</h2><LineChart label="Body weight over time" data={p.weights.map((w) => ({ label: fmtDate(w.date), value: w.weightKg }))} /></Card>
        {p.strength.map((s) => <Card key={s.exerciseId}><h2 className="mb-3 text-lg font-extrabold">{s.exercise} — estimated 1RM</h2><LineChart label={`${s.exercise} estimated one rep max`} data={s.series.map((x) => ({ label: fmtDate(x.date), value: x.e1rm }))} /></Card>)}
        {!p.strength.length && <EmptyState icon="chart" title="No strength data yet" text="Charts appear after the client logs workouts." />}</div>}</Section>}

      {tab === "messages" && <EmptyState icon="chat" title={`Message ${d.name.split(" ")[0]}`} text="Your conversation history lives in Messages." action={<Link href={`/messages?with=${d.clientId}`}><Button>Open conversation</Button></Link>} />}
      {tab === "sessions" && <EmptyState icon="calendar" title="Online sessions" text="Video session scheduling is not available in this version yet." />}

      {tab === "notes" && <div className="grid gap-4"><Card><h2 className="mb-1 text-lg font-extrabold">Private notes</h2><p className="mb-3 text-sm text-muted">Only you can see these. Clients never do.</p>
        <Textarea aria-label="New note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="e.g. Left knee is tender, avoid deep squats" /><ErrorText>{noteErr}</ErrorText>
        <Button className="mt-3" disabled={!note.trim()} onClick={addNote}>Save note</Button></Card>
        {notes.loading ? <SkeletonCards n={1} /> : notes.data?.items.map((n) => <Card key={n.id}><p className="whitespace-pre-wrap break-words">{n.body}</p><div className="mt-2 flex items-center justify-between text-sm text-muted">{fmtDate(n.createdAt)}<button className="font-semibold text-danger" onClick={async () => { await del(`/trainer/clients/${id}/notes/${n.id}`); notes.reload(); }}>Delete</button></div></Card>)}
        {notes.data && !notes.data.items.length && <p className="text-muted">No notes yet.</p>}</div>}

      <Modal open={assign} title="Assign a plan" onClose={() => setAssign(false)}>
        {tpls.loading ? <SkeletonCards n={1} /> : !tpls.data?.items.length ? <EmptyState icon="clipboard" title="No plan templates" text="Create a template first." action={<Link href="/trainer/plans/new"><Button>Create plan</Button></Link>} /> : <div className="grid gap-4">
          <Select aria-label="Plan template" value={tplId} onChange={(e) => setTplId(e.target.value)}><option value="">Choose a template…</option>{tpls.data.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          <p className="text-sm text-muted">The client gets their own copy; later template edits do not change it.</p><Button disabled={!tplId} onClick={doAssign}>Assign to {d.name.split(" ")[0]}</Button></div>}
      </Modal>
    </>
  );
}
