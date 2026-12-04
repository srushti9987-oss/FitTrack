"use client";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, Empty, ErrorText, Field, Input, Loading, PageHeader, Progress, Select } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import type { Exercise, Goal, Page } from "@/lib/types";

export default function Goals() {
  const goals = useApi<Goal[]>("/goals");
  const ex = useApi<Page<Exercise>>("/exercises?limit=100");
  const [exerciseId, setExerciseId] = useState(""); const [target, setTarget] = useState(""); const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault(); setError(null);
    try { await api("/goals", { method: "POST", body: { exerciseId: Number(exerciseId), targetKg: Number(target) } }); setTarget(""); goals.reload(); }
    catch (err) { setError((err as Error).message); }
  }
  async function remove(id: number) { await api(`/goals/${id}`, { method: "DELETE" }); goals.reload(); }
  return (
    <>
      <PageHeader title="Goals" sub="Set a target weight for any lift. Progress uses your heaviest logged set." />
      <Card className="mb-4"><form onSubmit={add} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <Field label="Exercise"><Select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} required><option value="">Choose...</option>{ex.data?.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
        <Field label="Target (kg)"><Input type="number" min={1} step={0.5} value={target} onChange={(e) => setTarget(e.target.value)} required /></Field>
        <div className="flex items-end"><Button>Set goal</Button></div></form><div className="mt-2"><ErrorText>{error}</ErrorText></div></Card>
      {goals.loading && !goals.data ? <Loading /> : !goals.data?.length ? <Card><Empty>No goals yet. Pick a lift above.</Empty></Card> : (
        <div className="grid gap-3">{goals.data.map((g) => (
          <Card key={g.id}><div className="mb-2 flex items-center justify-between gap-2"><h2 className="font-bold">{g.exercise}</h2><div className="flex items-center gap-2">{g.achieved && <Badge tone="ok">Achieved</Badge>}<span className="text-sm text-muted">{g.bestKg} / {g.targetKg} kg</span><Button variant="danger" onClick={() => remove(g.id)}>Delete</Button></div></div>
            <Progress value={g.progress} done={g.achieved} /></Card>))}</div>
      )}
    </>
  );
}
