"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AuthShell, authLink } from "@/components/auth/AuthShell";
import { FormAlert } from "@/components/auth/fields";
import { post } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function Verify() {
  const token = useSearchParams().get("token");
  const { refresh, user } = useAuth();
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [msg, setMsg] = useState(token ? "" : "This verification link is incomplete.");
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return; ran.current = true; // tokens are single-use: never submit twice (React strict mode)
    post("/auth/verify-email", { token }).then(async () => { setState("ok"); await refresh(); }).catch((e: Error) => { setState("error"); setMsg(e.message); });
  }, [token, refresh]);
  return (
    <AuthShell title="Email verification" footer={<Link className={authLink} href={user ? "/dashboard" : "/login"}>{user ? "Go to dashboard" : "Back to log in"}</Link>}>
      {state === "working" && <p className="flex items-center gap-3 text-muted" role="status"><span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" /><span>Verifying your email…</span></p>}
      {state === "ok" && <FormAlert tone="success">Your email is verified. Thanks!</FormAlert>}
      {state === "error" && <FormAlert tone="error">{msg || "This link is invalid or has expired."} Log in and use &ldquo;Resend verification&rdquo; to get a new one.</FormAlert>}
    </AuthShell>);
}
export default function Page() { return <Suspense><Verify /></Suspense>; }
