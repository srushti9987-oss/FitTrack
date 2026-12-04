"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, post } from "@/lib/api";
import { timeAgo, type Notification } from "@/lib/comms-types";
import { Icon } from "./Icon";
import { Button, ErrorState } from "./ui";

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [count, setCount] = useState(0); const [error, setError] = useState<string | null>(null);
  const btn = useRef<HTMLButtonElement>(null); const box = useRef<HTMLDivElement>(null);
  const [bump, setBump] = useState(false); const prev = useRef(0);

  const load = useCallback(async () => {
    try { const d = await api<{ items: Notification[]; unreadCount: number }>("/notifications"); setItems(d.items); setCount(d.unreadCount); setError(null); }
    catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { if (count > prev.current) { setBump(true); setTimeout(() => setBump(false), 600); } prev.current = count; }, [count]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", esc); window.addEventListener("mousedown", away);
    return () => { window.removeEventListener("keydown", esc); window.removeEventListener("mousedown", away); };
  }, [open]);

  const go = async (n: Notification) => { setOpen(false); if (!n.read) { await post(`/notifications/${n.id}/read`).catch(() => {}); load(); } if (n.link) router.push(n.link); };
  const readAll = async () => { await post("/notifications/read-all").catch(() => {}); load(); };

  return (
    <div className="relative">
      <button ref={btn} onClick={() => { setOpen(!open); if (!open) load(); }} aria-expanded={open} aria-haspopup="dialog" aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        className="relative grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:border-accent hover:text-ink">
        <Icon name="bell" className={`h-5 w-5 ${bump ? "ft-pop" : ""}`} />
        {count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-danger px-1 text-[11px] font-extrabold text-white">{count > 9 ? "9+" : count}</span>}
      </button>
      {open && (
        <div ref={box} role="dialog" aria-label="Notifications" className="ft-in fixed inset-x-3 top-16 z-50 max-h-[75vh] overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><h2 className="font-extrabold">Notifications</h2>
            {count > 0 && <Button variant="ghost" className="!min-h-[34px] !px-3 !py-1" onClick={readAll}>Mark all read</Button>}</div>
          {error ? <div className="p-4"><ErrorState message={error} onRetry={load} /></div> : !items ? <p className="p-6 text-center text-muted">Loading…</p> : !items.length
            ? <p className="p-8 text-center text-muted">You're all caught up. Messages, sessions and plans from your trainer show up here.</p>
            : items.map((n) => (
              <button key={n.id} onClick={() => go(n)} className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-raised">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-accent"}`} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className={`block truncate text-sm ${n.read ? "text-muted" : "font-bold"}`}>{n.title}</span>{n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}</span>
                <span className="shrink-0 text-xs text-muted">{timeAgo(n.createdAt)}</span>
              </button>))}
        </div>
      )}
    </div>
  );
}
