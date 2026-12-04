import Link from "next/link";
import { Icon, Logo } from "@/components/Icon";

const STATS = [["flame", "12", "day streak", "bg-accent text-white"], ["trophy", "7", "new records", "bg-pop text-bg"], ["weight", "48,250", "kg lifted", "bg-blue text-bg"]] as const;

export default function Landing() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
      <header className="flex items-center justify-between"><Logo />
        <nav className="flex items-center gap-3 text-sm font-bold"><Link href="/login" className="px-3 py-2 text-muted hover:text-ink">Log in</Link>
          <Link href="/register" className="rounded-xl bg-accent px-4 py-2.5 text-bg shadow-glow">Get started</Link></nav></header>
      <section className="grid flex-1 items-center gap-12 py-14 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="mb-4 text-sm font-bold uppercase tracking-[0.2em] text-accent">Strength tracking, simplified</p>
          <h1 className="text-6xl font-extrabold leading-[0.95] tracking-tight md:text-8xl">Your next <span className="text-accent">PR</span> starts here.</h1>
          <p className="mt-6 max-w-xl text-xl text-muted">Log every set, catch every personal record, and get weekly plans that add weight when you are ready and ease off when life gets busy.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/register" className="rounded-xl bg-accent px-7 py-4 text-lg font-bold text-bg shadow-glow transition hover:brightness-110">Create free account</Link>
            <Link href="/login" className="rounded-xl border border-line bg-raised px-7 py-4 text-lg font-semibold hover:border-accent">Log in</Link>
          </div>
        </div>
        <div className="grid gap-4" aria-hidden="true">
          {STATS.map(([icon, value, label, tone], i) => (
            <div key={label} className={`relative overflow-hidden rounded-3xl p-6 ${tone} ${i === 1 ? "lg:ml-10" : i === 2 ? "lg:ml-20" : ""}`}>
              <Icon name={icon} className="absolute -right-3 -top-3 h-28 w-28 opacity-15" />
              <div className="text-6xl font-extrabold leading-none tracking-tight">{value}</div><div className="mt-2 font-semibold opacity-80">{label}</div>
            </div>))}
        </div>
      </section>
    </main>
  );
}
