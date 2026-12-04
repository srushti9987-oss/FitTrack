"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/Icon";
import { Banner, Button, Card, ErrorState, SkeletonCards } from "@/components/ui";
import { ApiError, post, useApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function Accept() {
  const token = useSearchParams().get("token");
  const { user, loading: authLoading, refresh } = useAuth();
  const preview = useApi<{ trainerName: string; maskedEmail: string }>(token ? `/invitations/preview?token=${encodeURIComponent(token)}` : null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "declined">("idle"); const [err, setErr] = useState<string | null>(null);
  const next = encodeURIComponent(`/invite?token=${token}`);
  if (!token) return <ErrorState message="This invitation link is incomplete." />;
  if (preview.loading || authLoading) return <SkeletonCards n={1} />;
  if (preview.error || !preview.data) return <ErrorState message="This invitation is invalid, expired or was already used." />;
  const accept = async () => {
    setState("busy"); setErr(null);
    try { await post("/invitations/accept", { token }); await refresh(); setState("done"); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Could not accept."); setState("idle"); }
  };
  if (state === "done") return <Card className="text-center"><h1 className="text-3xl font-extrabold">You're connected</h1><p className="mt-2 text-muted">{preview.data.trainerName} can now see your training and assign plans.</p><Link href="/dashboard"><Button className="mt-5">Go to dashboard</Button></Link></Card>;
  return (
    <Card className="grid gap-4">
      <h1 className="text-3xl font-extrabold">{preview.data.trainerName} invited you</h1>
      <p className="text-muted">Accepting lets them view your workouts, nutrition logs and progress, assign plans and message you. You can leave any time from Settings. Invitation for {preview.data.maskedEmail}.</p>
      {!user ? <div className="grid gap-3"><Banner tone="blue">Log in or create an account with the invited email address to accept.</Banner>
        <Link href={`/login?next=${next}`}><Button className="w-full">Log in</Button></Link><Link href={`/register?next=${next}`}><Button variant="ghost" className="w-full">Create account</Button></Link></div>
        : <>{!user.emailVerified && <Banner tone="pop">Verify your email address first — we sent you a link.</Banner>}
          {err && <p role="alert" className="text-sm font-medium text-danger">{err}</p>}
          <div className="flex gap-3"><Button onClick={accept} disabled={state === "busy" || !user.emailVerified}>{state === "busy" ? "Accepting…" : "Accept invitation"}</Button></div></>}
    </Card>
  );
}
export default function InvitePage() {
  return <main className="mx-auto grid min-h-screen max-w-lg content-center gap-8 px-4 py-10"><div className="text-center"><Logo /></div><Suspense fallback={<SkeletonCards n={1} />}><Accept /></Suspense></main>;
}
