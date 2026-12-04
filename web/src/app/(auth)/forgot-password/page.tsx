"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell, authLink } from "@/components/auth/AuthShell";
import { FormAlert, SubmitButton, TextField } from "@/components/auth/fields";
import { api, post } from "@/lib/api";
import { emailError } from "@/lib/validation";

export default function ForgotPassword() {
  const [email, setEmail] = useState(""); const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const invalid = emailError(email);

  async function submit(e: FormEvent) {
    e.preventDefault(); setTouched(true);
    if (invalid || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await post<{ message: string }>("/auth/forgot-password", { email: email.trim() });
      setSent(r.message);
      // Local development only: no email provider is configured, so say so and offer the captured link instead of pretending mail was sent.
      const p = await api<{ devMail?: boolean }>("/auth/providers").catch(() => ({ devMail: false }));
      if (p.devMail) {
        const box = await api<{ emails: { to: string; text: string }[] }>("/dev/outbox").catch(() => ({ emails: [] }));
        const m = [...box.emails].reverse().find((x) => x.to === email.trim().toLowerCase() && x.text.includes("/reset-password?token="));
        const url = m?.text.match(/https?:\/\/\S*\/reset-password\?token=[\w-]+/)?.[0];
        if (url) setDevLink(new URL(url).pathname + new URL(url).search);
      }
    } catch (e2) { setError((e2 as Error).message); } finally { setBusy(false); }
  }

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we'll send you a link to choose a new password."
      footer={<>Remembered it? <Link className={authLink} href="/login">Back to log in</Link></>}>
      {sent ? (
        <div className="grid gap-4">
          <FormAlert tone="success">{sent}</FormAlert>
          <p className="text-sm text-muted">The link expires in 1 hour and works once. Check your spam folder if it doesn&apos;t arrive.</p>
          {devLink && (
            <div className="rounded-xl border border-blue/30 bg-blue/10 p-4 text-sm">
              <p className="font-semibold text-blue">Development mode</p>
              <p className="mt-1 text-muted">No email provider is configured, so nothing was emailed. The link was captured locally:</p>
              <Link href={devLink} className="mt-3 inline-flex font-bold text-accent hover:underline">Open the reset link →</Link>
            </div>)}
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-5" aria-label="Request password reset">
          {error && <FormAlert tone="error">{error}</FormAlert>}
          <TextField label="Email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email}
            onChange={(e) => { setError(null); setEmail(e.target.value); }} onBlur={() => setTouched(true)} error={touched ? invalid : null} required />
          <SubmitButton busy={busy} busyText="Sending…">Send reset link</SubmitButton>
        </form>)}
    </AuthShell>
  );
}
