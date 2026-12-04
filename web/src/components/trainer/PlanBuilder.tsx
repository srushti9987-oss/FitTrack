"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Input, Select, Tabs, Textarea, useToast } from "@/components/ui";
import { ApiError, del, post, put, useApi } from "@/lib/api";
import type { Exercise, Page } from "@/lib/types";
import type { PlanDay, PlanExercise, TrainerPlan } from "@/lib/trainer-types";

const blankDay = (n: number): PlanDay => ({ name: `Day ${String.fromCharCode(64 + n)}`, exercises: [] });
const num = (v: string) => (v === "" ? NaN : Number(v));

export function PlanBuilder({ initial }: { initial?: TrainerPlan }) {
  const router = useRouter(); const toast = useToast();
  const [name, setName] = useState(initial?.name ?? ""); const [desc, setDesc] = useState(initial?.description ?? "");
  const [days, setDays] = useState<PlanDay[]>(initial?.days.length ? initial.days : [blankDay(1)]);
  const [tab, setTab] = useState("0"); const [q, setQ] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const found = useApi<Page<Exercise>>(q.trim().length >= 2 ? `/exercises?q=${encodeURIComponent(q.trim())}&limit=6` : null);
  const i = Number(tab), day = days[i] ?? days[0];

  const setDay = (p: Partial<PlanDay>) => setDays(days.map((d, k) => (k === i ? { ...d, ...p } : d)));
  const addEx = (e: Exercise) => { setDay({ exercises: [...day.exercises, { exerciseId: e.id, name: e.name, sets: 3, reps: 10, weightKg: null, restSec: 90, instructions: "" }] }); setQ(""); };
  const setEx = (k: number, p: Partial<PlanExercise>) => setDay({ exercises: day.exercises.map((x, j) => (j === k ? { ...x, ...p } : x)) });
  const addDay = () => { if (days.length >= 7) return; setDays([...days, blankDay(days.length + 1)]); setTab(String(days.length)); };
  const removeDay = () => { if (days.length === 1) return; setDays(days.filter((_, k) => k !== i)); setTab("0"); };

  const save = async () => {
    setErr(null);
    if (name.trim().length < 2) return setErr("Give the plan a name.");
    for (const d of days) { if (!d.exercises.length) return setErr(`${d.name} needs at least one exercise.`);
      for (const e of d.exercises) if (!(e.sets >= 1 && e.sets <= 20 && e.reps >= 1 && e.reps <= 100)) return setErr(`Check sets (1–20) and reps (1–100) for ${e.name}.`); }
    setBusy(true);
    const body = { name, description: desc, days: days.map((d) => ({ name: d.name, exercises: d.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, reps: e.reps, weightKg: e.weightKg, restSec: e.restSec, instructions: e.instructions })) })) };
    try { initial ? await put(`/trainer/plans/${initial.id}`, body) : await post("/trainer/plans", body); toast("Plan saved."); router.push("/trainer/plans"); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "Could not save the plan."); } finally { setBusy(false); }
  };
  const archive = async () => { if (!initial) return; await del(`/trainer/plans/${initial.id}`); toast("Plan archived."); router.push("/trainer/plans"); };

  return (
    <div className="grid gap-5">
      <Card className="grid gap-4"><Field label="Plan name"><Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. 4-day upper/lower" /></Field>
        <Field label="Description"><Textarea value={desc} maxLength={500} onChange={(e) => setDesc(e.target.value)} className="min-h-[64px]" /></Field></Card>
      <div>
        <Tabs label="Plan days" value={tab} onChange={setTab} tabs={days.map((d, k) => ({ id: String(k), label: d.name }))} />
        <Card className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3"><Field label="Day name" className="flex-1"><Input value={day.name} maxLength={60} onChange={(e) => setDay({ name: e.target.value })} /></Field>
            <Button variant="ghost" onClick={addDay} disabled={days.length >= 7}>Add day</Button><Button variant="danger" onClick={removeDay} disabled={days.length === 1}>Remove day</Button></div>
          {day.exercises.map((e, k) => (
            <div key={k} className="rounded-xl border border-line bg-raised p-3">
              <div className="mb-3 flex items-center justify-between"><b>{e.name}</b>
                <div className="flex gap-1"><Button variant="ghost" className="!min-h-[36px] !px-2.5" aria-label="Move up" disabled={k === 0} onClick={() => { const x = [...day.exercises]; [x[k - 1], x[k]] = [x[k], x[k - 1]]; setDay({ exercises: x }); }}>↑</Button>
                  <Button variant="danger" className="!min-h-[36px]" onClick={() => setDay({ exercises: day.exercises.filter((_, j) => j !== k) })}>Remove</Button></div></div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Sets"><Input inputMode="numeric" value={Number.isNaN(e.sets) ? "" : e.sets} onChange={(v) => setEx(k, { sets: num(v.target.value) })} /></Field>
                <Field label="Reps"><Input inputMode="numeric" value={Number.isNaN(e.reps) ? "" : e.reps} onChange={(v) => setEx(k, { reps: num(v.target.value) })} /></Field>
                <Field label="Weight kg"><Input inputMode="decimal" placeholder="optional" value={e.weightKg ?? ""} onChange={(v) => setEx(k, { weightKg: v.target.value === "" ? null : num(v.target.value) })} /></Field>
                <Field label="Rest (sec)"><Input inputMode="numeric" value={e.restSec} onChange={(v) => setEx(k, { restSec: num(v.target.value) || 0 })} /></Field></div>
              <Field label="Instructions" className="mt-3"><Input value={e.instructions} maxLength={500} onChange={(v) => setEx(k, { instructions: v.target.value })} /></Field>
            </div>))}
          <div><Field label="Add exercise"><Input placeholder="Search exercises (2+ letters)" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
            {found.data?.items.length ? <div className="mt-2 grid gap-1">{found.data.items.map((e) => <button key={e.id} onClick={() => addEx(e)} className="flex min-h-[44px] items-center justify-between rounded-xl border border-line px-3 text-left hover:border-accent"><span className="font-semibold">{e.name}</span><span className="text-sm text-muted">{e.muscleGroup} · {e.equipment}</span></button>)}</div>
              : q.trim().length >= 2 && !found.loading ? <p className="mt-2 text-sm text-muted">No exercises match.</p> : null}</div>
        </Card>
      </div>
      <ErrorText>{err}</ErrorText>
      <div className="flex flex-wrap gap-3"><Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save plan"}</Button><Button variant="ghost" onClick={() => router.push("/trainer/plans")}>Cancel</Button>{initial && <Button variant="danger" onClick={archive}>Archive</Button>}</div>
    </div>
  );
}
