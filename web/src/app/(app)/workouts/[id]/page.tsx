"use client";
import { useParams } from "next/navigation";
import { WorkoutForm } from "@/components/WorkoutForm";
import { ErrorText, Loading, PageHeader } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Workout } from "@/lib/types";

export default function EditWorkout() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<Workout>(`/workouts/${id}`);
  if (loading) return <Loading />;
  if (!data) return <ErrorText>{error}</ErrorText>;
  return (<><PageHeader title="Edit workout" /><WorkoutForm initial={data} /></>);
}
