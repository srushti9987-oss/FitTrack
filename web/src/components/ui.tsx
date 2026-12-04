"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon } from "./Icon";

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "cyan" }) {
  const v = {
    primary: "bg-accent text-white font-bold shadow-glow hover:brightness-110",
    ghost: "border border-line bg-raised text-ink hover:border-accent",
    danger: "border border-line bg-raised text-danger hover:border-danger",
    cyan: "bg-blue text-bg font-bold shadow-cyan hover:brightness-110",
  }[variant];
  return <button className={cx("inline-flex min-h-[44px]  items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none", v, className)} {...p} />;
}
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cx("rounded-2xl border border-line bg-surface p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]", className)}>{children}</div>;
export const Field = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) => <label className={cx("grid gap-1.5 text-xs font-bold uppercase tracking-wider text-muted", className)}>{label}{children}</label>;
const inputCls = "w-full rounded-xl border border-line bg-raised px-3.5 py-2.5 text-base font-normal normal-case tracking-normal text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, p.className)} />;
export const Badge = ({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "accent" | "pop" | "ok" | "blue" }) => {
  const t = { muted: "bg-raised text-muted", accent: "bg-accent/15 text-accent", pop: "bg-pop/15 text-pop", ok: "bg-ok/15 text-ok", blue: "bg-blue/15 text-blue" }[tone];
  return <span className={cx("inline-block rounded-full px-2.5 py-1 text-xs font-bold", t)}>{children}</span>;
};
export const PageHeader = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">{title}</h1>{sub && <p className="mt-1.5 max-w-xl text-muted">{sub}</p>}</div>{action}
  </div>
);
const TONES = { plain: "bg-surface text-ink border-line", accent: "bg-accent text-white border-transparent", blue: "bg-blue text-bg border-transparent", pop: "bg-pop text-bg border-transparent" } as const;
export const Stat = ({ label, value, hint, tone = "plain", icon }: { label: string; value: ReactNode; hint?: string; tone?: keyof typeof TONES; icon?: string }) => (
  <div className={cx("relative overflow-hidden rounded-2xl border p-5", TONES[tone])}>
    {icon && <Icon name={icon} className="absolute -right-2 -top-2 h-20 w-20 opacity-15" />}
    <div className="text-4xl font-extrabold leading-none tracking-tight">{value}</div>
    <div className={cx("mt-2 text-sm font-semibold", tone === "plain" ? "text-muted" : "opacity-80")}>{label}</div>
    {hint && <div className={cx("mt-1 text-xs", tone === "plain" ? "text-muted" : "opacity-75")}>{hint}</div>}
  </div>
);
export const ErrorText = ({ children }: { children?: ReactNode }) => (children ? <p role="alert" className="text-sm font-medium text-danger">{children}</p> : null);
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-muted">{children}</p>;
export const Loading = () => <div className="animate-pulse space-y-3"><div className="h-10 w-1/3 rounded-xl bg-raised" /><div className="h-28 rounded-2xl bg-raised" /><div className="h-28 rounded-2xl bg-raised" /></div>;
export const Progress = ({ value, done }: { value: number; done?: boolean }) => (
  <div className="h-3 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><div className={cx("h-full rounded-full transition-all", done ? "bg-ok" : "bg-accent")} style={{ width: `${Math.min(100, value)}%` }} /></div>
);
export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange(p: number): void }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-5 flex items-center justify-center gap-3 text-sm">
      <Button variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <span className="text-muted">Page {page} of {pages}</span>
      <Button variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </div>
  );
}

export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(inputCls, "min-h-[96px] resize-y", p.className)} />;
export const Skeleton = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-xl bg-raised", className)} aria-hidden="true" />;
export const SkeletonCards = ({ n = 3 }: { n?: number }) => <div className="grid gap-4" role="status" aria-label="Loading">{Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-28" />)}</div>;

/** A useful empty state: says what this screen is for and offers the next action. */
export function EmptyState({ icon = "bolt", title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="ft-in grid place-items-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent"><Icon name={icon} className="h-7 w-7" /></span>
      <h3 className="text-xl font-extrabold">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message?: string | null; onRetry?: () => void }) {
  return (
    <div role="alert" className="grid place-items-center rounded-2xl border border-danger/40 bg-danger/10 px-6 py-10 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-danger/20 text-danger"><Icon name="alert" className="h-6 w-6" /></span>
      <h3 className="text-lg font-extrabold">That did not load</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{message ?? "Something went wrong."}</p>
      {onRetry && <Button variant="ghost" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export const Avatar = ({ name, size = "h-10 w-10", tone = "accent" }: { name: string; size?: string; tone?: "accent" | "blue" }) => (
  <span className={cx("grid shrink-0 place-items-center rounded-full font-extrabold", size, tone === "accent" ? "bg-accent/20 text-accent" : "bg-blue/20 text-blue")} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
);
export const Banner = ({ tone = "pop", children }: { tone?: "pop" | "ok" | "danger" | "blue"; children: ReactNode }) => {
  const t = { pop: "border-pop/40 bg-pop/10", ok: "border-ok/40 bg-ok/10", danger: "border-danger/40 bg-danger/10", blue: "border-blue/40 bg-blue/10" }[tone];
  return <div role="status" className={cx("rounded-xl border px-4 py-3 text-sm", t)}>{children}</div>;
};

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; badge?: number }[]; value: T; onChange(id: T): void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cx("min-h-[40px] whitespace-nowrap rounded-xl px-4 text-sm font-bold transition", value === t.id ? "bg-accent text-white shadow-glow" : "text-muted hover:text-ink")}>
          {t.label}{!!t.badge && <span className="ml-2 rounded-full bg-white/20 px-1.5 text-xs">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); prev?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid items-end bg-black/70 backdrop-blur-sm sm:place-items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="ft-in max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-6 shadow-2xl focus:outline-none sm:max-w-lg sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-2xl font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-raised hover:text-ink"><Icon name="x" className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

type Toast = { id: number; text: string; tone: "ok" | "danger" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6" aria-live="polite">
        {items.map((t) => <div key={t.id} className={cx("ft-in pointer-events-auto rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur", t.tone === "ok" ? "border-ok/50 bg-surface text-ok" : "border-danger/50 bg-surface text-danger")}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
