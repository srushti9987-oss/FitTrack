"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Badge, Button, Card, ErrorText, Field, Input, Loading, PageHeader, Pager, Select, Stat } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LEVELS, MUSCLES, cap } from "@/lib/constants";
import type { Exercise, Page, User } from "@/lib/types";

type AdminUser = User & { createdAt: string };
const empty = { name: "", muscleGroup: "chest", equipment: "", difficulty: "beginner", isCompound: false };

export default function Admin() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && user?.role !== "admin") router.replace("/dashboard"); }, [loading, user, router]);
  const isAdmin = user?.role === "admin";
  const [uPage, setUPage] = useState(1); const [ePage, setEPage] = useState(1); const [q, setQ] = useState("");
  const overview = useApi<{ users: number; exercises: number; workouts: number; newUsersLast7Days: number }>(isAdmin ? "/admin/overview" : null);
  const users = useApi<Page<AdminUser>>(isAdmin ? `/admin/users?page=${uPage}&limit=6` : null);
  const exs = useApi<Page<Exercise>>(isAdmin ? `/exercises?page=${ePage}&limit=8${q ? `&q=${encodeURIComponent(q)}` : ""}` : null);
  const [form, setForm] = useState(empty); const [editing, setEditing] = useState<number | null>(null); const [error, setError] = useState<string | null>(null);
  if (!isAdmin) return <Loading />;

  async function saveExercise(e: FormEvent) {
    e.preventDefault(); setError(null);
    try { await api(editing ? `/exercises/${editing}` : "/exercises", { method: editing ? "PUT" : "POST", body: form }); setForm(empty); setEditing(null); exs.reload(); overview.reload(); }
    catch (err) { setError((err as Error).message); }
  }
  async function removeExercise(id: number) {
    if (!confirm("Delete this exercise?")) return;
    try { await api(`/exercises/${id}`, { method: "DELETE" }); exs.reload(); overview.reload(); } catch (err) { setError((err as Error).message); }
  }
  async function setRole(id: number, role: "user" | "admin") {
    try { await api(`/admin/users/${id}/role`, { method: "PATCH", body: { role } }); users.reload(); } catch (err) { setError((err as Error).message); }
  }
  return (
    <>
      <PageHeader title="Admin" sub="Platform overview, users and the exercise database." />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="users" value={overview.data?.users ?? "-"} /><Stat label="new this week" value={overview.data?.newUsersLast7Days ?? "-"} /><Stat label="workouts logged" value={overview.data?.workouts ?? "-"} /><Stat label="exercises" value={overview.data?.exercises ?? "-"} />
      </div>
      <ErrorText>{error}</ErrorText>
      <Card className="mb-4"><h2 className="mb-3 text-lg font-bold">Users</h2>
        {users.data?.items.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0">
            <div><div className="font-semibold">{u.name}</div><div className="text-sm text-muted">{u.email}</div></div>
            <div className="flex items-center gap-2"><Badge tone={u.role === "admin" ? "pop" : "muted"}>{u.role}</Badge>
              {u.id !== user?.id && <Button variant="ghost" onClick={() => setRole(u.id, u.role === "admin" ? "user" : "admin")}>{u.role === "admin" ? "Make user" : "Make admin"}</Button>}</div>
          </div>))}
        {users.data && <Pager page={users.data.page} pages={users.data.pages} onChange={setUPage} />}</Card>
      <Card><h2 className="mb-3 text-lg font-bold">{editing ? "Edit exercise" : "Add exercise"}</h2>
        <form onSubmit={saveExercise} className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Name" className="lg:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} /></Field>
          <Field label="Muscle"><Select value={form.muscleGroup} onChange={(e) => setForm({ ...form, muscleGroup: e.target.value })}>{MUSCLES.map((m) => <option key={m} value={m}>{cap(m)}</option>)}</Select></Field>
          <Field label="Equipment"><Input value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} required minLength={2} /></Field>
          <Field label="Difficulty"><Select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>{LEVELS.map((l) => <option key={l} value={l}>{cap(l)}</option>)}</Select></Field>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.isCompound} onChange={(e) => setForm({ ...form, isCompound: e.target.checked })} />Compound lift</label>
          <div className="flex gap-2 lg:col-span-4"><Button>{editing ? "Save changes" : "Add exercise"}</Button>{editing && <Button type="button" variant="ghost" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</Button>}</div>
        </form>
        <Input className="mb-3" placeholder="Search exercises" value={q} onChange={(e) => { setQ(e.target.value); setEPage(1); }} aria-label="Search exercises" />
        {exs.data?.items.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0">
            <div><span className="font-semibold">{e.name}</span> <span className="text-sm text-muted">{cap(e.muscleGroup)} · {cap(e.difficulty)}{e.isCompound ? " · compound" : ""}</span></div>
            <div className="flex gap-2"><Button variant="ghost" onClick={() => { setEditing(e.id); setForm({ name: e.name, muscleGroup: e.muscleGroup, equipment: e.equipment, difficulty: e.difficulty, isCompound: e.isCompound }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</Button><Button variant="danger" onClick={() => removeExercise(e.id)}>Delete</Button></div>
          </div>))}
        {exs.data && <Pager page={exs.data.page} pages={exs.data.pages} onChange={setEPage} />}</Card>
    </>
  );
}
