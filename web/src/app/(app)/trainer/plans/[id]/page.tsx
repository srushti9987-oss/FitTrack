"use client";
import { useParams } from "next/navigation";
import { PlanBuilder } from "@/components/trainer/PlanBuilder";
import { ErrorState, PageHeader, SkeletonCards } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { TrainerPlan } from "@/lib/trainer-types";

export default function EditPlan() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<TrainerPlan>(`/trainer/plans/${id}`);
  if (loading) return <SkeletonCards />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;
  return <><PageHeader title={data.name} sub="Editing a template does not change plans already assigned to clients." /><PlanBuilder initial={data} /></>;
}
