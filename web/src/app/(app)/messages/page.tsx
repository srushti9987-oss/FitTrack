"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Avatar, Button, EmptyState, ErrorState, Input, SkeletonCards, cx } from "@/components/ui";
import { api, post, fmtTime } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { timeAgo, type Conversation, type Message } from "@/lib/comms-types";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });

function Thread({ conv, onBack, onChanged }: { conv: Conversation; onBack(): void; onChanged(): void }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<Message[] | null>(null); const [error, setError] = useState<string | null>(null);
  const [canSend, setCanSend] = useState(conv.canSend); const [text, setText] = useState(""); const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<{ items: Message[]; canSend: boolean }>(`/messages?conversationId=${conv.id}&limit=50`);
      setMsgs((cur) => [...d.items, ...(cur ?? []).filter((m) => m.pending || m.failed)]); setCanSend(d.canSend); setError(null);
      if (d.items.some((m) => m.senderId !== user?.id && !m.read)) { await post(`/conversations/${conv.id}/read`).catch(() => {}); onChanged(); }
    } catch (e) { setError((e as Error).message); }
  }, [conv.id, user?.id, onChanged]);
  useEffect(() => { setMsgs(null); load(); const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  const send = async (body: string, tempId?: number) => {
    const id = tempId ?? -Date.now();
    setSending(true);
    setMsgs((m) => [...(m ?? []).filter((x) => x.id !== id), { id, senderId: user!.id, body, createdAt: new Date().toISOString(), read: false, pending: true }]);
    try { const saved = await post<Message>("/messages", { conversationId: conv.id, body }); setMsgs((m) => (m ?? []).map((x) => (x.id === id ? saved : x))); onChanged(); }
    catch { setMsgs((m) => (m ?? []).map((x) => (x.id === id ? { ...x, pending: false, failed: true } : x))); }
    finally { setSending(false); }
  };
  const submit = () => { const b = text.trim(); if (!b || sending) return; setText(""); send(b); };

  let lastDay = "";
  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={`Conversation with ${conv.other.name}`}>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button onClick={onBack} aria-label="Back to conversations" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-raised md:hidden"><Icon name="arrow" className="h-5 w-5 rotate-180" /></button>
        <Avatar name={conv.other.name} tone="blue" /><div className="font-extrabold">{conv.other.name}</div>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {error && <ErrorState message={error} onRetry={load} />}
        {!msgs && !error && <SkeletonCards n={2} />}
        {msgs && !msgs.length && <p className="py-10 text-center text-muted">No messages yet. Say hello.</p>}
        {msgs?.map((m) => {
          const mine = m.senderId === user?.id; const d = day(m.createdAt); const sep = d !== lastDay; lastDay = d;
          return (<div key={m.id}>
            {sep && <div className="my-3 text-center text-xs font-bold uppercase tracking-wider text-muted">{d}</div>}
            <div className={cx("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cx("max-w-[82%] rounded-2xl px-4 py-2.5", mine ? "rounded-br-md bg-accent text-white" : "rounded-bl-md bg-raised", m.pending && "opacity-60")}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <div className={cx("mt-1 text-[11px]", mine ? "text-white/70" : "text-muted")}>{m.failed ? <button className="font-bold underline" onClick={() => send(m.body, m.id)}>Failed — tap to retry</button> : m.pending ? "Sending…" : fmtTime(m.createdAt)}{mine && m.read && !m.pending && " · Read"}</div>
              </div></div></div>);
        })}
        <div ref={end} />
      </div>
      {canSend ? (
        <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="sr-only" htmlFor="composer">Message</label>
          <textarea id="composer" rows={1} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Write a message"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-line bg-raised px-3.5 py-2.5 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30" />
          <Button type="submit" disabled={!text.trim() || sending} aria-label="Send message"><Icon name="send" className="h-5 w-5" /></Button>
        </form>
      ) : <p className="border-t border-line p-4 text-center text-sm text-muted">You are no longer connected, so this conversation is read-only.</p>}
    </section>
  );
}

function Messages() {
  const sp = useSearchParams(); const withId = sp.get("with"); const cParam = sp.get("c");
  const [convs, setConvs] = useState<Conversation[] | null>(null); const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState(""); const [active, setActive] = useState<number | null>(cParam ? Number(cParam) : null);

  const load = useCallback(async () => {
    try { setConvs((await api<{ items: Conversation[] }>(`/conversations${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`)).items); setError(null); } catch (e) { setError((e as Error).message); }
  }, [q]);
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 20_000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (!withId) return; post<{ id: number }>("/conversations", { withUserId: Number(withId) }).then((r) => { setActive(r.id); load(); }).catch((e) => setError(e.message)); }, [withId, load]);

  const current = convs?.find((c) => c.id === active) ?? null;
  return (
    <div className="-mx-4 -my-6 md:mx-0 md:my-0">
      <h1 className="sr-only">Messages</h1>
      <div className="grid h-[calc(100vh-9.5rem)] min-h-[420px] overflow-hidden border-line bg-surface md:h-[calc(100vh-9rem)] md:grid-cols-[320px_1fr] md:rounded-2xl md:border">
        <aside className={cx("flex min-h-0 flex-col border-r border-line", current ? "hidden md:flex" : undefined)}>
          <div className="border-b border-line p-3"><Input aria-label="Search conversations" placeholder="Search people or messages" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {error && !convs ? <div className="p-3"><ErrorState message={error} onRetry={load} /></div> : !convs ? <div className="p-3"><SkeletonCards n={3} /></div> : !convs.length
              ? <div className="p-4"><EmptyState icon="chat" title={q ? "No matches" : "No conversations yet"} text={q ? "Try another search." : "You can chat with your trainer or clients once you are connected."} /></div>
              : convs.map((c) => (
                <button key={c.id} onClick={() => setActive(c.id)} aria-current={c.id === active} className={cx("flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left hover:bg-raised", c.id === active && "bg-raised")}>
                  <Avatar name={c.other.name} tone="blue" />
                  <span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><span className={cx("truncate", c.unreadCount ? "font-extrabold" : "font-semibold")}>{c.other.name}</span>{c.lastMessage && <span className="shrink-0 text-xs text-muted">{timeAgo(c.lastMessage.at)}</span>}</span>
                    <span className="block truncate text-sm text-muted">{c.lastMessage ? `${c.lastMessage.mine ? "You: " : ""}${c.lastMessage.body}` : "No messages yet"}</span></span>
                  {c.unreadCount > 0 && <span className="grid h-6 min-w-[24px] place-items-center rounded-full bg-accent px-1.5 text-xs font-extrabold text-white" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}
                </button>))}
          </div>
        </aside>
        <div className={cx("min-h-0", !current ? "hidden md:grid md:place-items-center" : undefined)}>
          {current ? <Thread key={current.id} conv={current} onBack={() => setActive(null)} onChanged={load} /> : <p className="text-muted">Select a conversation</p>}
        </div>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense fallback={<SkeletonCards />}><Messages /></Suspense>; }
