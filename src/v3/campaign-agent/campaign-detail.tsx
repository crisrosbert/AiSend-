"use client";

// src/v3/campaign-agent/campaign-detail.tsx — one AI campaign, v3 look.
// Loading, 20s refresh, live stats and pause/resume/stop are copied unchanged from the old page;
// only the markup is new (coloured tiles, v3 chips, journey timeline).

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Pause, Play, Square } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./campaign.css";

type Tone = "ok" | "wait" | "bad" | "info" | "draft";

interface Live {
  day: { current: number; total: number };
  budget: { plannedMax: number; spent: number; remaining: number; balance: number | null };
  clicks: number | null;
  attention: Array<{ contactId: string; name: string | null; phone: string; reason: "waiting" | "unreachable"; detail: string }>;
  counts: { waiting: number; unreachable: number };
}
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Campaign { id: string; name: string; goal: string; status: string; error: string | null; est_contacts: number; est_cost: number }
interface Step { id: string; grp: number; variant: number; label: string; body: string; status: string; error: string | null; wait_hours: number; rule: string | null; broadcast_id: string | null; run_at: string | null; kind: string; rewrite_count: number; rejection_reason: string | null }
interface Bc { id: string; total_recipients: number; sent_count: number; delivered_count: number; read_count: number; replied_count: number; failed_count: number }

const CAMPAIGN_STATUS: Record<string, { tone: Tone; label: string }> = {
  running: { tone: "ok", label: "Running" },
  paused: { tone: "wait", label: "Paused" },
  completed: { tone: "info", label: "Completed" },
  cancelled: { tone: "draft", label: "Cancelled" },
  failed: { tone: "bad", label: "Failed" },
};
const STEP_STATUS: Record<string, { tone: Tone; label: string }> = {
  waiting_template: { tone: "wait", label: "Waiting for Meta approval" },
  ready: { tone: "info", label: "Approved, queued" },
  sending: { tone: "ok", label: "Sending" },
  done: { tone: "info", label: "Sent" },
  skipped: { tone: "draft", label: "Skipped" },
  failed: { tone: "bad", label: "Failed" },
};

export function CampaignDetailV3() {
  const { id } = useParams<{ id: string }>();
  const supabase = useMemo(() => createClient(), []);
  const [c, setC] = useState<Campaign | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [bcs, setBcs] = useState<Record<string, Bc>>({});
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [live, setLive] = useState<Live | null>(null);

  const load = useCallback(async () => {
    const { data: camp } = await supabase.from("campaign_agents").select("id, name, goal, status, error, est_contacts, est_cost").eq("id", id).maybeSingle();
    if (!camp) { setMissing(true); return; }
    setC(camp as Campaign);
    fetch(`/api/campaign-agent/${id}/live`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.day) setLive(d as Live); }).catch(() => {});
    const { data: st } = await supabase.from("campaign_steps").select("id, grp, variant, label, body, status, error, wait_hours, rule, broadcast_id, run_at, kind, rewrite_count, rejection_reason").eq("campaign_id", id).order("grp").order("variant");
    const list = (st ?? []) as Step[];
    setSteps(list);
    const ids = list.map((s) => s.broadcast_id).filter((x): x is string => !!x);
    if (ids.length) {
      const { data: b } = await supabase.from("broadcasts").select("id, total_recipients, sent_count, delivered_count, read_count, replied_count, failed_count").in("id", ids);
      setBcs(Object.fromEntries(((b ?? []) as Bc[]).map((x) => [x.id, x])));
    }
  }, [supabase, id]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(action: "pause" | "resume" | "cancel") {
    if (action === "cancel" && !window.confirm("Stop this campaign? Messages not yet sent will not be sent.")) return;
    setBusy(true);
    try {
      const r = await fetch("/api/campaign-agent/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Failed");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  if (missing) return (
    <div className="w-full px-5 pt-8 sm:px-7 lg:px-10">
      <div className="v3-card v3-empty"><b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Campaign not found</b><Link href="/campaign-agent" className="ca3-back">Back to AI campaigns</Link></div>
    </div>
  );
  if (!c) return <div className="p-10 text-[13px]" style={{ color: "var(--ink-3)" }}>Loading…</div>;

  const totals = Object.values(bcs).reduce(
    (a, b) => ({ sent: a.sent + b.sent_count, delivered: a.delivered + b.delivered_count, read: a.read + b.read_count, replied: a.replied + b.replied_count }),
    { sent: 0, delivered: 0, read: 0, replied: 0 },
  );
  const s = CAMPAIGN_STATUS[c.status] ?? CAMPAIGN_STATUS.completed;
  const finished = ["completed", "cancelled", "failed"].includes(c.status);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title={c.name}
        subtitle={<span className="inline-flex items-center gap-2"><span className={`v3-chip ${s.tone}`}>{s.label}</span>{c.est_contacts.toLocaleString("en-IN")} contacts</span>}
        actions={
          <>
            <Link href="/campaign-agent" className="ca3-back">← AI campaigns</Link>
            {!finished && (
              <>
                {c.status === "paused"
                  ? <Button disabled={busy} onClick={() => act("resume")}><Play size={14} /> Resume</Button>
                  : <Button variant="outline" disabled={busy} onClick={() => act("pause")}><Pause size={14} /> Pause</Button>}
                <Button variant="outline" disabled={busy} onClick={() => act("cancel")}><Square size={13} /> Stop</Button>
              </>
            )}
          </>
        }
      />

      {c.error && <div className="ca3-warn">{c.error}</div>}

      {live && (
        <div className="v3-tiles">
          <div className="v3-t green"><div className="k">Journey</div><div className="v" style={{ fontSize: 20 }}>{finished ? "Finished" : `Day ${live.day.current} of ${live.day.total}`}</div></div>
          <div className="v3-t amber"><div className="k">Spent so far</div><div className="v">{inr(live.budget.spent)}</div></div>
          <div className="v3-t violet"><div className="k">Budget left (of max)</div><div className="v">{inr(live.budget.remaining)}</div></div>
          <div className="v3-t blue"><div className="k">Link clicks</div><div className="v">{live.clicks === null ? "No link" : live.clicks.toLocaleString("en-IN")}</div></div>
        </div>
      )}
      {live && live.budget.balance !== null && (
        <p className="ca3-note">Planned maximum {inr(live.budget.plannedMax)} (if every follow-up reached everyone). Wallet balance {inr(live.budget.balance)}.</p>
      )}

      <div className="v3-tiles">
        <div className="v3-t green"><div className="k">Sent</div><div className="v">{totals.sent.toLocaleString("en-IN")}</div></div>
        <div className="v3-t blue"><div className="k">Delivered</div><div className="v">{totals.delivered.toLocaleString("en-IN")}</div></div>
        <div className="v3-t teal"><div className="k">Read</div><div className="v">{totals.read.toLocaleString("en-IN")}</div></div>
        <div className="v3-t violet"><div className="k">Replied</div><div className="v">{totals.replied.toLocaleString("en-IN")}</div></div>
      </div>

      {live && live.attention.length > 0 && (
        <section className="v3-card" style={{ marginBottom: 16 }}>
          <div className="v3-hd">
            <h2>Needs your attention</h2>
            <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{live.counts.waiting} waiting for a reply · {live.counts.unreachable} could not be reached</span>
          </div>
          <ul className="ca3-list">
            {live.attention.map((p) => (
              <li key={p.contactId}>
                <span className={`v3-chip ${p.reason === "waiting" ? "wait" : "bad"}`}>{p.reason === "waiting" ? "Waiting for you" : "Not reachable"}</span>
                <b>{p.name || "No name"}</b>
                <span className="mut">{p.phone}</span>
                <span className="mut">{p.detail}</span>
                {p.reason === "waiting" && <Link href={`/inbox?q=${encodeURIComponent(p.phone)}`} className="ca3-open">Open chat</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="v3-card">
        <div className="v3-hd"><h2>Journey</h2><span style={{ fontSize: 12.5, color: "var(--ink-3)", maxWidth: 520 }}>{c.goal}</span></div>
        <ol className="ca3-steps">
          {steps.map((st) => {
            const ss = STEP_STATUS[st.status] ?? STEP_STATUS.ready;
            const b = st.broadcast_id ? bcs[st.broadcast_id] : undefined;
            return (
              <li key={st.id} className="ca3-step">
                <span className={`ca3-dotn ${ss.tone}`} aria-hidden />
                <div className="sb">
                  <div className="sh">
                    <b>
                      {st.kind === "retry" ? "Retry of failed deliveries" : st.grp === 0 ? `First message${steps.filter((x) => x.grp === 0 && x.kind !== "retry").length > 1 ? ` · version ${String.fromCharCode(65 + st.variant)}` : ""}` : `Follow-up ${st.grp}`} · {st.label}
                    </b>
                    <span className={`v3-chip ${ss.tone}`}>{ss.label}</span>
                    {st.grp > 0 && st.kind !== "retry" && <small>{st.wait_hours}h after previous · to people who {st.rule === "not_read" ? "did not read it" : "did not reply"}</small>}
                    {st.run_at && st.status === "ready" && new Date(st.run_at) > new Date() && <small>sends {new Date(st.run_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>}
                  </div>
                  <p className="msg">{st.body.replace(/\{\{\s*1\s*\}\}/g, "[name]")}</p>
                  {b && <p className="stats">{b.total_recipients} queued · {b.sent_count} sent · {b.delivered_count} delivered · {b.read_count} read · {b.replied_count} replied · {b.failed_count} failed</p>}
                  {st.rewrite_count > 0 && <p className="warn">Meta rejected the earlier wording{st.rejection_reason ? ` (${st.rejection_reason})` : ""}. The AI rewrote it and submitted it again{st.rewrite_count > 1 ? ` (${st.rewrite_count} times)` : ""}.</p>}
                  {st.error && <p className="err">{st.error}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
