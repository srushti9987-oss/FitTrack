"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Pct, StatusBadge, goalLabel } from "@/components/trainer/Bits";
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, ErrorText, Field, Input, Modal, PageHeader, SkeletonCards, Tabs, useToast } from "@/components/ui";
import { ApiError, del, fmtDate, post, useApi } from "@/lib/api";
import type { ClientRow } from "@/lib/trainer-types";
import { emailError } from "@/lib/validation";

function Clients() {
  const sp = useSearchParams();
  const toast = useToast();
  const [status, setStatus] = useState<"all" | "ACTIVE" | "PENDING">("all");
  const [q, setQ] = useState(""); const [attn, setAttn] = useState(false);
  const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useApi<{ items: ClientRow[] }>(`/trainer/clients?status=${status === "all" ? "all" : status}${dq ? `&q=${encodeURIComponent(dq)}` : ""}${attn ? "&attention=1" : ""}`);
  const [inviteOpen, setInviteOpen] = useState(sp.get("invite") === "1");
  const [email, setEmail] = useState(""); const [note, setNote] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ClientRow | null>(null);

  const invite = async () => {
    const e = emailError(email); if (e) return setErr(e);
    setBusy(true); setErr(null);
    try { await post("/trainer/clients/invite", { email, note: note || undefined }); toast(`Invitation sent to ${email.trim().toLowerCase()}`); setInviteOpen(false); setEmail(""); setNote(""); reload(); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "Could not send the invitation."); } finally { setBusy(false); }
  };
  const resend = async (c: ClientRow) => { try { await post(`/trainer/clients/${c.relId}/resend`); toast("Invitation resent."); } catch (x) { toast((x as Error).message, "danger"); } };
  const revoke = async () => { if (!confirm) return; try { await del(`/trainer/clients/${confirm.relId}`); toast(confirm.status === "PENDING" ? "Invitation cancelled." : "Client removed. Their access to you ended."); setConfirm(null); reload(); } catch (x) { toast((x as Error).message, "danger"); } };

  return (
    <>
      <PageHeader title="Clients" sub="Search, filter and open any client." action={<Button onClick={() => setInviteOpen(true)}>Invite client</Button>} />
      <Tabs<"all" | "ACTIVE" | "PENDING"> label="Client status" value={status} onChange={setStatus} tabs={[{ id: "all", label: "All" }, { id: "ACTIVE", label: "Active" }, { id: "PENDING", label: "Pending" }]} />
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1"><Input aria-label="Search clients" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Button variant={attn ? "primary" : "ghost"} aria-pressed={attn} onClick={() => setAttn(!attn)}>Needs attention</Button>
      </div>
      {loading ? <SkeletonCards n={3} /> : error || !data ? <ErrorState message={error} onRetry={reload} /> : !data.items.length ? (
        <EmptyState icon="users" title={dq || attn ? "No clients match" : "No clients yet"} text={dq || attn ? "Try clearing the search or filters." : "Invite someone by email. They join by accepting the invitation."} action={!dq && !attn && <Button onClick={() => setInviteOpen(true)}>Invite client</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((c) => (
            <Card key={c.relId} className="ft-in transition hover:border-accent/50">
              <div className="mb-4 flex items-start gap-3">
                <Avatar name={c.name ?? c.email} />
                <div className="min-w-0 flex-1">
                  {c.status === "ACTIVE" ? <Link href={`/trainer/clients/${c.clientId}`} className="block truncate text-lg font-extrabold hover:text-accent">{c.name}</Link> : <div className="truncate text-lg font-extrabold">{c.email}</div>}
                  <div className="truncate text-sm text-muted">{c.status === "ACTIVE" ? `${goalLabel(c.goal)} · ${c.email}` : "Waiting for them to accept"}</div>
                </div>
                <StatusBadge status={c.status} />
              </div>
              {c.status === "ACTIVE" && <div className="grid gap-3">
                <Pct label="Workouts (last 2 weeks)" value={c.workoutAdherencePct} /><Pct label="Nutrition (last 7 days)" value={c.nutritionAdherencePct} />
                <div className="text-sm text-muted">{c.lastWorkoutDate ? `Last workout ${fmtDate(c.lastWorkoutDate)}` : "No workouts logged yet"}</div>
                {c.needsAttention && <div className="flex flex-wrap gap-2">{c.attentionReasons.map((r) => <Badge key={r} tone="pop">{r}</Badge>)}</div>}
              </div>}
              <div className="mt-4 flex flex-wrap gap-2">
                {c.status === "PENDING" && <Button variant="ghost" onClick={() => resend(c)}>Resend</Button>}
                {c.status !== "REVOKED" && <Button variant="danger" onClick={() => setConfirm(c)}>{c.status === "PENDING" ? "Cancel invite" : "Remove"}</Button>}
              </div>
            </Card>))}
        </div>
      )}
      <Modal open={inviteOpen} title="Invite a client" onClose={() => setInviteOpen(false)}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); invite(); }} noValidate>
          <Field label="Client email"><Input type="email" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} aria-invalid={!!err} aria-describedby="inv-err" placeholder="client@example.com" /></Field>
          <Field label="Personal note (optional)"><Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field>
          <div id="inv-err"><ErrorText>{err}</ErrorText></div>
          <p className="text-sm text-muted">They get an email with a link that expires in 14 days. Your email must be verified to invite clients.</p>
          <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</Button>
        </form>
      </Modal>
      <Modal open={!!confirm} title={confirm?.status === "PENDING" ? "Cancel invitation?" : "Remove client?"} onClose={() => setConfirm(null)}>
        <p className="mb-5 text-muted">{confirm?.status === "PENDING" ? "The invitation link will stop working." : `You will immediately lose access to ${confirm?.name}'s data. Plans you assigned stay visible to them.`}</p>
        <div className="flex gap-3"><Button variant="ghost" onClick={() => setConfirm(null)}>Keep</Button><Button variant="danger" onClick={revoke}>Confirm</Button></div>
      </Modal>
    </>
  );
}
export default function Page() { return <Suspense fallback={<SkeletonCards />}><Clients /></Suspense>; }
