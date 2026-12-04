"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Empty, ErrorText, Input, Loading, PageHeader, Pager, Select } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import type { Exercise, Page, PRecord, Workout } from "@/lib/types";

export default function Workouts() {
  const [q, setQ] = useState(""); const [exerciseId, setExerciseId] = useState(""); const [page, setPage] = useState(1);
  const [flash, setFlash] = useState<PRecord[]>([]);
  const qs = new URLSearchParams({ page: String(page), limit: "8", ...(q && { q }), ...(exerciseId && { exerciseId }) });
  const { data, loading, error, reload } = useApi<Page<Workout>>(`/workouts?${qs}`);
  const ex = useApi<Page<Exercise>>("/exercises?limit=100");
  useEffect(() => { const raw = sessionStorage.getItem("ft-flash"); if (raw) { sessionStorage.removeItem("ft-flash"); setFlash(JSON.parse(raw)); } }, []);

  async function remove(id: number) {
    if (!confirm("Delete this workout? This cannot be undone.")) return;
    await api(`/workouts/${id}`, { method: "DELETE" }); reload();
  }
  return (
    <>
      <PageHeader title="Workouts" sub="Your full history." action={<Link href="/workouts/new"><Button>Log workout</Button></Link>} />
      {flash.length > 0 && <div role="status" className="mb-4 rounded-2xl border border-pop bg-pop/10 p-4 font-semibold">New personal record{flash.length > 1 ? "s" : ""}: {flash.map((r) => `${r.exercise} ${r.weightKg} kg × ${r.reps}`).join(", ")}</div>}
      <Card className="mb-4 grid gap-3 sm:grid-cols-2">
        <Input placeholder="Search title or notes" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search workouts" />
        <Select value={exerciseId} onChange={(e) => { setExerciseId(e.target.value); setPage(1); }} aria-label="Filter by exercise"><option value="">All exercises</option>{ex.data?.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
      </Card>
      {loading && !data ? <Loading /> : error ? <ErrorText>{error}</ErrorText> : !data?.items.length ? <Card><Empty>No workouts found.</Empty></Card> : (
        <div className="grid gap-3">
          {data.items.map((w) => (
            <Card key={w.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h2 className="text-lg font-bold">{w.title}</h2><p className="text-sm text-muted">{w.date}{w.durationMin ? ` · ${w.durationMin} min` : ""}</p></div>
                <div className="flex gap-2"><Link href={`/workouts/${w.id}`}><Button variant="ghost">Edit</Button></Link><Button variant="danger" onClick={() => remove(w.id)}>Delete</Button></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">{w.entries.map((e) => <Badge key={e.id} tone="accent">{e.exercise}: {e.sets}×{e.reps} @ {e.weightKg} kg</Badge>)}</div>
              {w.notes && <p className="mt-2 text-sm text-muted">{w.notes}</p>}
            </Card>
          ))}
        </div>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}
