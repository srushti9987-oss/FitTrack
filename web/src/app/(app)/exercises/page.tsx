"use client";
import { useState } from "react";
import { Badge, Card, Empty, ErrorText, Input, Loading, PageHeader, Pager, Select } from "@/components/ui";
import { useApi } from "@/lib/api";
import { LEVELS, MUSCLES, cap } from "@/lib/constants";
import type { Exercise, Page } from "@/lib/types";

export default function Exercises() {
  const [q, setQ] = useState(""); const [muscle, setMuscle] = useState(""); const [level, setLevel] = useState(""); const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), limit: "12", ...(q && { q }), ...(muscle && { muscleGroup: muscle }), ...(level && { difficulty: level }) });
  const { data, loading, error } = useApi<Page<Exercise>>(`/exercises?${qs}`);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  return (
    <>
      <PageHeader title="Exercises" sub="Browse the exercise database." />
      <Card className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input placeholder="Search by name" value={q} onChange={(e) => reset(setQ)(e.target.value)} aria-label="Search exercises" />
        <Select value={muscle} onChange={(e) => reset(setMuscle)(e.target.value)} aria-label="Muscle group"><option value="">All muscle groups</option>{MUSCLES.map((m) => <option key={m} value={m}>{cap(m)}</option>)}</Select>
        <Select value={level} onChange={(e) => reset(setLevel)(e.target.value)} aria-label="Difficulty"><option value="">All levels</option>{LEVELS.map((l) => <option key={l} value={l}>{cap(l)}</option>)}</Select>
      </Card>
      {loading && !data ? <Loading /> : error ? <ErrorText>{error}</ErrorText> : !data?.items.length ? <Card><Empty>No exercises match.</Empty></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((e) => (
            <Card key={e.id}><h2 className="font-bold">{e.name}</h2><p className="mb-3 text-sm text-muted">{cap(e.equipment)}</p>
              <div className="flex flex-wrap gap-2"><Badge tone="accent">{cap(e.muscleGroup)}</Badge><Badge>{cap(e.difficulty)}</Badge>{e.isCompound && <Badge tone="pop">Compound</Badge>}</div></Card>
          ))}
        </div>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}
