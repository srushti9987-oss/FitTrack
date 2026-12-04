"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, ErrorText, Field, Input, Loading, PageHeader, Select, Stat } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { ACTIVITY, GOALS, LEVELS, cap } from "@/lib/constants";
import type { Metrics, Profile } from "@/lib/types";

type Res = { profile: Profile; metrics: Metrics | null };
const num = (s: string) => (s === "" ? null : Number(s));

export default function ProfilePage() {
  const { data, loading, error: loadError } = useApi<Res>("/profile");
  const [f, setF] = useState<Record<string, string>>({});
  const [res, setRes] = useState<Res | null>(null);
  const [msg, setMsg] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!data) return;
    const p = data.profile; setRes(data);
    setF({ age: p.age?.toString() ?? "", sex: p.sex ?? "", heightCm: p.heightCm?.toString() ?? "", weightKg: p.weightKg?.toString() ?? "", activityLevel: p.activityLevel, goal: p.goal, experience: p.experience, daysPerWeek: String(p.daysPerWeek), sessionMinutes: String(p.sessionMinutes) });
  }, [data]);
  const on = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null); setError(null);
    try {
      setRes(await api<Res>("/profile", { method: "PUT", body: { age: num(f.age), sex: f.sex || null, heightCm: num(f.heightCm), weightKg: num(f.weightKg), activityLevel: f.activityLevel, goal: f.goal, experience: f.experience, daysPerWeek: Number(f.daysPerWeek), sessionMinutes: Number(f.sessionMinutes) } }));
      setMsg("Profile saved.");
    } catch (err) { setError((err as Error).message); }
  }
  if (loading) return <Loading />;
  if (!data) return <ErrorText>{loadError}</ErrorText>;
  const m = res?.metrics;
  return (
    <>
      <PageHeader title="Profile" sub="Your body stats and training preferences drive your nutrition targets and your plan." />
      {m ? <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`BMI · ${m.bmiCategory}`} value={m.bmi} /><Stat label="BMR (kcal at rest)" value={m.bmr} /><Stat label="TDEE (kcal to maintain)" value={m.tdee} />
        <Stat label="Calorie target" value={m.calorieTarget} hint={`P ${m.proteinG} g · C ${m.carbsG} g · F ${m.fatG} g`} /></div>
        : <Card className="mb-4 text-muted">Fill in age, sex, height and weight to see BMI, BMR, TDEE and your calorie target.</Card>}
      <form onSubmit={save} className="grid gap-4">
        <Card className="grid gap-4 sm:grid-cols-4"><h2 className="text-lg font-bold sm:col-span-4">Body</h2>
          <Field label="Age"><Input type="number" min={13} max={100} value={f.age ?? ""} onChange={on("age")} /></Field>
          <Field label="Sex"><Select value={f.sex ?? ""} onChange={on("sex")}><option value="">Select...</option><option value="male">Male</option><option value="female">Female</option></Select></Field>
          <Field label="Height (cm)"><Input type="number" min={100} max={250} step={0.5} value={f.heightCm ?? ""} onChange={on("heightCm")} /></Field>
          <Field label="Weight (kg)"><Input type="number" min={30} max={300} step={0.1} value={f.weightKg ?? ""} onChange={on("weightKg")} /></Field></Card>
        <Card className="grid gap-4 sm:grid-cols-2"><h2 className="text-lg font-bold sm:col-span-2">Training</h2>
          <Field label="Goal"><Select value={f.goal ?? ""} onChange={on("goal")}>{GOALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label="Experience"><Select value={f.experience ?? ""} onChange={on("experience")}>{LEVELS.map((l) => <option key={l} value={l}>{cap(l)}</option>)}</Select></Field>
          <Field label="Activity level"><Select value={f.activityLevel ?? ""} onChange={on("activityLevel")}>{ACTIVITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label="Days per week"><Select value={f.daysPerWeek ?? ""} onChange={on("daysPerWeek")}>{[1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{d}</option>)}</Select></Field>
          <Field label="Session length (minutes)"><Input type="number" min={20} max={180} step={5} value={f.sessionMinutes ?? ""} onChange={on("sessionMinutes")} /></Field></Card>
        <ErrorText>{error}</ErrorText>{msg && <p role="status" className="text-sm text-ok">{msg}</p>}
        <div><Button>Save profile</Button></div>
      </form>
    </>
  );
}
