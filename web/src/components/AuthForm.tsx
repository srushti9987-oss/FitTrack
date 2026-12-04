"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { emailError, nameError, passwordRules } from "@/lib/validation";
import { Icon } from "./Icon";
import { AuthShell, authLink } from "./auth/AuthShell";
import { FormAlert, PasswordField, SubmitButton, TextField } from "./auth/fields";
import { cx } from "./ui";

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled. You can try again or use your email and password.",
  google_failed: "We couldn't complete Google sign-in. Please try again.",
  google_unverified: "Your Google email address isn't verified, so we can't sign you in with it.",
  google_unavailable: "Google sign-in isn't available right now. Please use your email and password.",
};
/** Only same-site relative paths are honoured (the server enforces the same rule for the Google flow). */
export const safeNext = (v: string | null, fallback: string) => (v && /^\/(?![/\\])/.test(v) ? v : fallback);

const GoogleG = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" /><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
);

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const isLogin = mode === "login";
  const next = params.get("next");
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "" });
  const [accountType, setAccountType] = useState<"user" | "trainer">("user");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(OAUTH_ERRORS[params.get("error") ?? ""] ?? null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [google, setGoogle] = useState(false);

  // The button only appears when the server says Google sign-in is actually configured.
  useEffect(() => { api<{ google: boolean }>("/auth/providers").then((p) => setGoogle(p.google)).catch(() => setGoogle(false)); }, []);

  const rules = passwordRules(v.password);
  const errors = {
    name: isLogin ? null : nameError(v.name),
    email: emailError(v.email),
    password: isLogin ? (v.password ? null : "Enter your password.") : rules.every((r) => r.ok) ? null : "Password does not meet all the rules.",
    confirm: isLogin ? null : !v.confirm ? "Confirm your password." : v.confirm === v.password ? null : "Passwords do not match.",
  };
  const valid = !errors.name && !errors.email && !errors.password && !errors.confirm;
  const on = (k: keyof typeof v) => (e: { target: { value: string } }) => { setError(null); setV((x) => ({ ...x, [k]: e.target.value })); };
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const err = (k: keyof typeof errors) => (touched[k] ? errors[k] : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || done) return;
    setTouched({ name: true, email: true, password: true, confirm: true });
    if (!valid) return;
    setBusy(true); setError(null);
    try {
      if (isLogin) await login(v.email.trim(), v.password); else await register({ name: v.name.trim(), email: v.email.trim(), password: v.password, confirmPassword: v.confirm, accountType });
      setDone(true);
      router.replace(safeNext(next, isLogin ? "/dashboard" : "/profile"));
    } catch (e2) { setError((e2 as Error).message); setBusy(false); }
  }

  const other = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <AuthShell
      title={isLogin ? "Welcome back" : "Create your account"}
      subtitle={isLogin ? "Log in to pick up where you left off." : "Free to start. Takes under a minute."}
      footer={<>{isLogin ? "New to FitTrack? " : "Already have an account? "}<Link className={authLink} href={(isLogin ? "/register" : "/login") + other}>{isLogin ? "Create an account" : "Log in"}</Link></>}>
      {google && (
        <>
          <a href={`/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-line bg-raised px-4 py-3 text-base font-semibold text-ink transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
            <GoogleG />Continue with Google
          </a>
          <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
        </>
      )}
      <form onSubmit={submit} noValidate className="grid gap-5" aria-label={isLogin ? "Log in" : "Create account"}>
        {error && <FormAlert tone="error">{error}</FormAlert>}
        {done && <FormAlert tone="success">{isLogin ? "Signed in. Taking you to your dashboard…" : "Account created. Setting things up…"}</FormAlert>}
        {!isLogin && (
          <fieldset className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-raised/50 p-1" aria-label="Account type">
            {([["user", "I want to train"], ["trainer", "I'm a trainer"]] as const).map(([val, label]) => (
              <label key={val} className={cx("cursor-pointer rounded-lg px-3 py-2 text-center text-sm font-semibold transition focus-within:ring-2 focus-within:ring-accent/50", accountType === val ? "bg-accent text-white shadow-glow" : "text-muted hover:text-ink")}>
                <input type="radio" name="accountType" value={val} checked={accountType === val} onChange={() => setAccountType(val)} className="sr-only" />{label}
              </label>))}
          </fieldset>)}
        {!isLogin && <TextField label="Full name" value={v.name} onChange={on("name")} onBlur={blur("name")} autoComplete="name" placeholder="Priya Sharma" error={err("name")} required />}
        <TextField label="Email" type="email" inputMode="email" value={v.email} onChange={on("email")} onBlur={blur("email")} autoComplete="email" placeholder="you@example.com" error={err("email")} required />
        <div>
          <PasswordField label="Password" show={show} onToggle={() => setShow(!show)} value={v.password} onChange={on("password")} onBlur={blur("password")} autoComplete={isLogin ? "current-password" : "new-password"} error={isLogin ? err("password") : null}
            right={isLogin ? <Link href="/forgot-password" className="text-sm font-semibold text-accent hover:underline focus:outline-none focus-visible:underline">Forgot password?</Link> : undefined} required />
          {!isLogin && (
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5" aria-label="Password rules">
              {rules.map((r) => <li key={r.label} className={`flex items-center gap-2 text-sm ${r.ok ? "text-ok" : "text-muted"}`}><span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${r.ok ? "bg-ok text-bg" : "border border-line"}`}>{r.ok && <Icon name="check" className="h-3 w-3" />}</span><span><span className="sr-only">{r.ok ? "Met: " : "Not met: "}</span>{r.label}</span></li>)}
            </ul>)}
        </div>
        {!isLogin && <PasswordField label="Confirm password" show={show} onToggle={() => setShow(!show)} value={v.confirm} onChange={on("confirm")} onBlur={blur("confirm")} autoComplete="new-password" error={err("confirm")} required />}
        <SubmitButton busy={busy || done} busyText={done ? "Redirecting…" : isLogin ? "Logging in…" : "Creating account…"}>{isLogin ? "Log in" : "Create account"}</SubmitButton>
      </form>
    </AuthShell>
  );
}
