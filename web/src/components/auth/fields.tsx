"use client";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "../ui";

const base = "w-full rounded-xl border bg-raised px-3.5 py-3 text-base text-ink placeholder:text-muted/60 transition focus:outline-none focus:ring-2";
const ok = "border-line focus:border-accent focus:ring-accent/30";
const bad = "border-danger/70 focus:border-danger focus:ring-danger/25";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: ReactNode; right?: ReactNode };

/** Labelled input with an inline error wired up for screen readers (aria-invalid + aria-describedby). */
export function TextField({ label, error, hint, right, className, id, ...p }: Props) {
  const uid = useId(); const fid = id ?? uid; const eid = `${fid}-err`;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={fid} className="text-sm font-semibold text-ink">{label}</label>{right}
      </div>
      <input id={fid} {...p} aria-invalid={!!error} aria-describedby={error ? eid : undefined} className={cx(base, error ? bad : ok, className)} />
      {error ? <p id={eid} role="alert" className="mt-1.5 text-sm font-medium text-danger">{error}</p> : hint}
    </div>
  );
}

/** Password input with an accessible show/hide toggle. */
export function PasswordField({ show, onToggle, ...p }: Props & { show: boolean; onToggle(): void }) {
  return (
    <div className="relative">
      <TextField {...p} type={show ? "text" : "password"} className="pr-20" />
      <button type="button" onClick={onToggle} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-[2.1rem] rounded-lg px-2.5 py-1.5 text-xs font-bold text-blue hover:bg-blue/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue/50">
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function Spinner() { return <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />; }

/** Full-width primary submit that disables itself and shows progress while busy. */
export function SubmitButton({ busy, children, busyText = "Please wait…" }: { busy: boolean; children: ReactNode; busyText?: string }) {
  return (
    <button type="submit" disabled={busy} aria-busy={busy}
      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-base font-bold text-white shadow-glow transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none">
      {busy && <Spinner />}{busy ? busyText : children}
    </button>
  );
}

export const FormAlert = ({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) => (
  <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-xl border px-4 py-3 text-sm font-medium",
    tone === "error" && "border-danger/40 bg-danger/10 text-danger", tone === "success" && "border-ok/40 bg-ok/10 text-ok", tone === "info" && "border-blue/30 bg-blue/10 text-ink")}>{children}</div>
);
