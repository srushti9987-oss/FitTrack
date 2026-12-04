"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { Icon, Logo } from "./Icon";
import { NotificationBell } from "./NotificationBell";
import { Avatar, Banner, Button, Loading, Modal, ToastProvider, useToast } from "./ui";

function VerifyBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const [sent, setSent] = useState(false);
  if (!user || user.emailVerified) return null;
  const resend = async () => { try { await post("/auth/resend-verification"); setSent(true); toast("Verification email sent."); } catch (e) { toast((e as Error).message, "danger"); } };
  return (
    <div className="mb-6"><Banner tone="pop"><div className="flex flex-wrap items-center justify-between gap-3">
      <span><b>Verify your email</b> to unlock trainer invitations and messaging. We sent a link to {user.email}.</span>
      <Button variant="ghost" className="!min-h-[36px] !py-1.5" disabled={sent} onClick={resend}>{sent ? "Sent" : "Resend email"}</Button>
    </div></Banner></div>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  useEffect(() => setMore(false), [path]);
  if (loading || !user) return <main className="mx-auto max-w-5xl p-6"><Loading /></main>;
  const items = navFor(user);
  const primary = items.filter((i) => i.primary).slice(0, 4);
  const secondary = items.filter((i) => !primary.includes(i));
  const isOn = (href: string) => path === href || (href !== "/trainer" && path.startsWith(href + "/"));
  const out = async () => { await logout(); router.replace("/login"); };
  const roleLabel = user.role === "trainer" ? "Trainer" : user.role === "admin" ? "Admin" : user.isClient ? "Client" : "Member";
  return (
    <div className="min-h-screen md:grid md:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-line bg-surface/80 backdrop-blur md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="px-6 py-6"><Link href={user.role === "trainer" ? "/trainer" : "/dashboard"}><Logo /></Link></div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3" aria-label="Main">
          {items.map((i) => { const on = isOn(i.href); return (
            <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined}
              className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${on ? "bg-accent font-bold text-white shadow-glow" : "text-muted hover:bg-raised hover:text-ink"}`}>
              <Icon name={i.icon} className="h-[18px] w-[18px]" />{i.label}</Link>); })}
        </nav>
        <div className="border-t border-line p-4">
          <div className="mb-3 flex items-center gap-3"><Avatar name={user.name} />
            <div className="min-w-0"><div className="truncate text-sm font-bold">{user.name}</div><div className="truncate text-xs text-muted">{roleLabel}</div></div></div>
          <Button variant="ghost" className="w-full" onClick={out}>Log out</Button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/80 px-4 py-3 backdrop-blur md:justify-end md:px-8">
          <Link href="/dashboard" className="md:hidden"><Logo size="text-xl" /></Link>
          <div className="flex items-center gap-2"><NotificationBell /></div>
        </header>
        <main className="ft-in ft-pb mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-10 md:pb-10">
          <VerifyBanner />
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Primary">
        {primary.map((i) => { const on = isOn(i.href); return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-bold ${on ? "text-accent" : "text-muted"}`}>
            <Icon name={i.icon} className="h-6 w-6" />{i.short ?? i.label}</Link>); })}
        <button onClick={() => setMore(true)} className="flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-bold text-muted"><Icon name="more" className="h-6 w-6" />More</button>
      </nav>
      <Modal open={more} title="More" onClose={() => setMore(false)}>
        <div className="grid gap-1">
          {secondary.map((i) => <Link key={i.href} href={i.href} className="flex items-center gap-3 rounded-xl px-3 py-3.5 font-semibold hover:bg-raised"><Icon name={i.icon} className="h-5 w-5 text-accent" />{i.label}</Link>)}
          <button onClick={out} className="flex items-center gap-3 rounded-xl px-3 py-3.5 text-left font-semibold text-danger hover:bg-raised"><Icon name="logout" className="h-5 w-5" />Log out</button>
        </div>
      </Modal>
    </div>
  );
}

export const Shell = ({ children }: { children: ReactNode }) => <ToastProvider><ShellInner>{children}</ShellInner></ToastProvider>;
