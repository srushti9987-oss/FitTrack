"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, todayLocal, useApi } from "@/lib/api";
import type { Exercise, Page, PRecord, Workout } from "@/lib/types";
import { Button, Card, ErrorText, Field, Input, Select } from "./ui";

interface Row { exerciseId: string; sets: string; reps: string; weightKg: string }
const blank = (): Row => ({ exerciseId: "", sets: "3", reps: "8", weightKg: "20" });

export function WorkoutForm({ initial }: { initial?: Workout }) {
  const router = useRouter();
  const { data: ex } = useApi<Page<Exercise>>("/exercises?limit=100");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState(initial?.date ?? todayLocal());
  const [duration, setDuration] = useState(initial?.durationMin ? String(initial.durationMin) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [rows, setRows] = useState<Row[]>(initial ? initial.entries.map((e) => ({ exerciseId: String(e.exerciseId), sets: String(e.sets), reps: String(e.reps), weightKg: String(e.weightKg) })) : [blank()]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A plan can hand over a ready-made session through sessionStorage.
  useEffect(() => {
    if (initial) return;
    const raw = sessionStorage.getItem("ft-prefill");
    if (!raw) return;
    sessionStorage.removeItem("ft-prefill");
    try {
      const p = JSON.parse(raw) as { title: string; entries: { exerciseId: number; sets: number; reps: number; weightKg: number }[] };
      setTitle(p.title); setRows(p.entries.map((e) => ({ exerciseId: String(e.exerciseId), sets: String(e.sets), reps: String(e.reps), weightKg: String(e.weightKg) })));
    } catch { /* ignore a corrupt prefill */ }
  }, [initial]);

  const set = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (rows.some((r) => !r.exerciseId)) return setError("Choose an exercise for every row.");
    const body = { date, title, durationMin: duration ? Number(duration) : null, notes, entries: rows.map((r) => ({ exerciseId: Number(r.exerciseId), sets: Number(r.sets), reps: Number(r.reps), weightKg: Number(r.weightKg) })) };
    setBusy(true);
    try {
      if (initial) await api(`/workouts/${initial.id}`, { method: "PUT", body });
      else { const r = await api<{ newRecords: PRecord[] }>("/workouts", { method: "POST", body }); if (r.newRecords.length) sessionStorage.setItem("ft-flash", JSON.stringify(r.newRecords)); }
      router.push("/workouts");
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card className="grid gap-4 sm:grid-cols-3">
        <Field label="Title" className="sm:col-span-2"><Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} placeholder="e.g. Push day" /></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label="Duration (minutes)"><Input type="number" min={1} max={600} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Optional" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="How did it feel?" /></Field>
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-lg font-bold">Exercises</h2>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-3 gap-2 border-b border-line pb-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <Field label="Exercise" className="col-span-3 sm:col-span-1"><Select value={r.exerciseId} onChange={(e) => set(i, "exerciseId", e.target.value)} required><option value="">Choose...</option>{ex?.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
            <Field label="Sets"><Input type="number" min={1} max={20} value={r.sets} onChange={(e) => set(i, "sets", e.target.value)} required /></Field>
            <Field label="Reps"><Input type="number" min={1} max={100} value={r.reps} onChange={(e) => set(i, "reps", e.target.value)} required /></Field>
            <Field label="Kg"><Input type="number" min={0} step={0.5} value={r.weightKg} onChange={(e) => set(i, "weightKg", e.target.value)} required /></Field>
            <div className="col-span-3 flex items-end sm:col-span-1"><Button type="button" variant="danger" disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>Remove</Button></div>
          </div>
        ))}
        <div><Button type="button" variant="ghost" onClick={() => setRows((x) => [...x, blank()])}>Add exercise</Button></div>
      </Card>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-3"><Button disabled={busy}>{busy ? "Saving..." : initial ? "Save changes" : "Save workout"}</Button><Button type="button" variant="ghost" onClick={() => router.push("/workouts")}>Cancel</Button></div>
    </form>
  );
}
