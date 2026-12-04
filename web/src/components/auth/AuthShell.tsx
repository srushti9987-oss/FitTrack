import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Logo } from "../Icon";

const PERKS = [["trophy", "Every personal record caught automatically"], ["plan", "Plans that adapt to what you lifted last time"], ["flame", "Calorie and macro targets from your body stats"]] as const;

/** Shared frame for every auth screen: brand panel on desktop, compact header on mobile, one centred card. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line bg-surface/60 p-12 lg:flex lg:flex-col lg:justify-between" aria-hidden="true">
        <Link href="/" tabIndex={-1}><Logo /></Link>
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-[0.2em] text-blue">Train smarter</p>
          <p className="text-7xl font-extrabold leading-[0.95] tracking-tight">Lift.<br />Log.<br /><span className="text-accent">Level up.</span></p>
          <ul className="mt-10 grid gap-4">{PERKS.map(([icon, text]) => <li key={text} className="flex items-center gap-3 text-lg text-muted"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-raised text-pop"><Icon name={icon} /></span>{text}</li>)}</ul>
        </div>
        <svg viewBox="0 0 400 60" className="w-full max-w-md opacity-90">{[18, 30, 24, 42, 36, 52, 46, 58].map((h, i) => <rect key={i} x={i * 50 + 8} y={60 - h} width="34" height={h} rx="8" className={i === 7 ? "fill-accent" : "fill-blue/60"} />)}</svg>
      </aside>

      <section className="flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 inline-block lg:hidden" aria-label="FitTrack home"><Logo /></Link>
          <div className="rounded-3xl border border-line bg-surface/80 p-6 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.8),inset_0_1px_0_rgb(255_255_255/0.05)] backdrop-blur sm:p-8">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
            {subtitle && <p className="mb-7 mt-2 text-muted">{subtitle}</p>}
            {children}
          </div>
          {footer && <p className="mt-6 text-center text-sm text-muted">{footer}</p>}
        </div>
      </section>
    </main>
  );
}

export const authLink = "font-bold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:underline";
