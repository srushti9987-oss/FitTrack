"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { AuthShell, authLink } from "@/components/auth/AuthShell";
import { FormAlert, PasswordField, SubmitButton } from "@/components/auth/fields";
import { post } from "@/lib/api";
import { passwordRules } from "@/lib/validation";

function Reset() {
  const token = useSearchParams().get("token");
  const [pw, setPw] = useState(""); const [confirm, setConfirm] = useState(""); const [show, setShow] = useState(false);
  const [touched, setTouched] = useState({ pw: false, confirm: false });
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [done, setDone] = useState(false);
  const rules = passwordRules(pw);
  const pwErr = rules.every((r) => r.ok) ? null : "Password does not meet all the rules.";
  const confirmErr = !confirm ? "Confirm your new password." : confirm === pw ? null : "Passwords do not match.";

  if (!token) return (
    <AuthShell title="Link incomplete" subtitle="This reset link is missing its token. Request a new one to continue." footer={<Link className={authLink} href="/login">Back to log in</Link>}>
      <Link href="/forgot-password" className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-4 py-3 font-bold text-white shadow-glow">Request a new link</Link>
    </AuthShell>);

  if (done) return (
    <AuthShell title="Password updated" subtitle="You were signed out everywhere for safety. Log in with your new password.">
      <FormAlert tone="success">Your password was changed successfully.</FormAlert>
      <Link href="/login" className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-4 py-3 font-bold text-white shadow-glow">Go to log in</Link>
    </AuthShell>);

  async function submit(e: FormEvent) {
    e.preventDefault(); setTouched({ pw: true, confirm: true });
    if (pwErr || confirmErr || busy) return;
    setBusy(true); setError(null);
    try { await post("/auth/reset-password", { token, password: pw, confirmPassword: confirm }); setDone(true); }
    catch (e2) { setError((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <AuthShell title="Choose a new password" subtitle="Pick something strong you don't use anywhere else." footer={<Link className={authLink} href="/login">Back to log in</Link>}>
      <form onSubmit={submit} noValidate className="grid gap-5" aria-label="Set a new password">
        {error && <FormAlert tone="error">{error} <Link href="/forgot-password" className="underline">Request a new link</Link></FormAlert>}
        <div>
          <PasswordField label="New password" show={show} onToggle={() => setShow(!show)} value={pw} autoComplete="new-password" onChange={(e) => { setError(null); setPw(e.target.value); }} onBlur={() => setTouched((t) => ({ ...t, pw: true }))} error={touched.pw ? pwErr : null} required />
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5" aria-label="Password rules">
            {rules.map((r) => <li key={r.label} className={`flex items-center gap-2 text-sm ${r.ok ? "text-ok" : "text-muted"}`}><span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${r.ok ? "bg-ok text-bg" : "border border-line"}`}>{r.ok && <Icon name="check" className="h-3 w-3" />}</span><span><span className="sr-only">{r.ok ? "Met: " : "Not met: "}</span>{r.label}</span></li>)}
          </ul>
        </div>
        <PasswordField label="Confirm new password" show={show} onToggle={() => setShow(!show)} value={confirm} autoComplete="new-password" onChange={(e) => { setError(null); setConfirm(e.target.value); }} onBlur={() => setTouched((t) => ({ ...t, confirm: true }))} error={touched.confirm ? confirmErr : null} required />
        <SubmitButton busy={busy} busyText="Updating…">Update password</SubmitButton>
      </form>
    </AuthShell>);
}
export default function Page() { return <Suspense><Reset /></Suspense>; }
