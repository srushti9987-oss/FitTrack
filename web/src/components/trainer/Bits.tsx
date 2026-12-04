"use client";
import { Badge, Progress } from "@/components/ui";

export const Pct = ({ label, value }: { label: string; value: number | null }) => (
  <div>
    <div className="mb-1 flex justify-between text-xs font-semibold text-muted"><span>{label}</span><span className="text-ink">{value == null ? "No data yet" : `${value}%`}</span></div>
    {value == null ? <div className="h-3 rounded-full border border-dashed border-line" /> : <Progress value={value} done={value >= 80} />}
  </div>
);
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={status === "ACTIVE" ? "ok" : status === "PENDING" ? "pop" : "muted"}>{status === "ACTIVE" ? "Active" : status === "PENDING" ? "Invited" : "Revoked"}</Badge>;
export const goalLabel = (g: string | null) => ({ lose_fat: "Lose fat", build_muscle: "Build muscle", strength: "Get stronger", maintain: "Maintain" } as Record<string, string>)[g ?? ""] ?? "Goal not set";
