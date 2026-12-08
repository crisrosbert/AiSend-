"use client";

// src/v3/broadcasts/broadcasts.tsx
//
// Campaigns list (/broadcasts) in the same v3 look as the Leads page: coloured
// summary tiles, one rounded card with search + pills + table + pager.
// Data and logic are the SAME as the previous page: same Supabase query, same
// draft delete route, same resume link. Only markup and CSS changed.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, Radio, Zap, CheckCircle2, Eye, Search, Play, Trash2, Clock, AlertTriangle, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import type { Broadcast } from "@/types";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./broadcasts.css";

type StatusFilter = "all" | "running" | "scheduled" | "sent" | "failed";
type Tone = "ok" | "info" | "wait" | "bad" | "draft";

const PER = 10;
const STEP_LABELS = ["Template", "Audience", "Personalise", "Review"];

const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const compact = (n: number) =>
  n >= 10000000 ? `${(n / 10000000).toFixed(2)}Cr`
  : n >= 100000 ? `${(n / 100000).toFixed(2)}L`
  : n >= 1000 ? `${(n / 1000).toFixed(1)}K`
  : n.toLocaleString("en-IN");

function statusInfo(b: Broadcast): { label: string; tone: Tone; icon: "ok" | "live" | "sched" | "bad" } {
  switch (b.status) {
    case "sending": return { label: "Sending", tone: "info", icon: "live" };
    case "scheduled": return { label: "Scheduled", tone: "wait", icon: "sched" };
    case "sent": return { label: "Completed", tone: "ok", icon: "ok" };
    case "failed": return { label: b.failed_count > 0 ? `${b.failed_count} failed` : "Failed", tone: "bad", icon: "bad" };
    default: return { label: String(b.status), tone: "draft", icon: "ok" };
  }
}

export function BroadcastsV3() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { businessId, loading: businessLoading } = useBusiness();

  const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
  const [drafts, setDrafts] = useState<Broadcast[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    if (businessLoading) return;
    if (!businessId) {
      setDrafts([]);
      setBroadcasts([]);
      setLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from("broadcasts")
        .select("*")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const all = (data ?? []) as Broadcast[];
      setDrafts(all.filter((b) => b.status === "draft"));
      setBroadcasts(all.filter((b) => b.status !== "draft"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load broadcasts");
    } finally {
      setLoading(false);
    }
  }, [supabase, businessId, businessLoading]);

  useEffect(() => {
    // load() only sets state after its awaited request returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function deleteDraft(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/broadcasts/draft?id=${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "Delete failed");
      }
      toast.success("Draft deleted");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete draft");
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  }

  const counts = useMemo(
    () => ({
      all: broadcasts.length,
      running: broadcasts.filter((b) => b.status === "sending").length,
      scheduled: broadcasts.filter((b) => b.status === "scheduled").length,
      sent: broadcasts.filter((b) => b.status === "sent").length,
      failed: broadcasts.filter((b) => b.status === "failed").length,
    }),
    [broadcasts],
  );

  const totals = useMemo(() => {
    // eslint-disable-next-line react-hooks/purity -- the 30-day window only needs the time of this calculation
    const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const delivered30 = broadcasts
      .filter((b) => new Date(b.created_at).getTime() >= since)
      .reduce((s, b) => s + (b.delivered_count ?? 0), 0);
    const delivered = broadcasts.reduce((s, b) => s + (b.delivered_count ?? 0), 0);
    const read = broadcasts.reduce((s, b) => s + (b.read_count ?? 0), 0);
    return { delivered30, readRate: pct(read, delivered) };
  }, [broadcasts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return broadcasts.filter((b) => {
      if (status === "running" ? b.status !== "sending" : status !== "all" && b.status !== status) return false;
      if (!q) return true;
      return [b.name, b.template_name].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [broadcasts, status, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const rows = filtered.slice((cur - 1) * PER, cur * PER);
  const from = filtered.length ? (cur - 1) * PER + 1 : 0;
  const to = Math.min(filtered.length, cur * PER);
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const tiles: [string, string, string, React.ReactNode][] = [
    ["green", "Total campaigns", counts.all.toLocaleString("en-IN"), <Radio key="a" size={13} aria-hidden />],
    ["blue", "Sending now", counts.running.toLocaleString("en-IN"), <Zap key="b" size={13} aria-hidden />],
    ["violet", "Delivered (30 days)", compact(totals.delivered30), <CheckCircle2 key="c" size={13} aria-hidden />],
    ["teal", "Read rate", `${totals.readRate}%`, <Eye key="d" size={13} aria-hidden />],
  ];

  const pills: [StatusFilter, string, number][] = [
    ["all", "All", counts.all],
    ["running", "Sending", counts.running],
    ["scheduled", "Scheduled", counts.scheduled],
    ["sent", "Completed", counts.sent],
    ...(counts.failed > 0 ? ([["failed", "Failed", counts.failed]] as [StatusFilter, string, number][]) : []),
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Campaigns"
        subtitle={`${broadcasts.length} total · ${drafts.length} draft${drafts.length === 1 ? "" : "s"} · send bulk messages with approved templates`}
        live={counts.running > 0 ? { label: `${counts.running} sending now` } : undefined}
        actions={
          <Link href="/broadcasts/new" className="bc3-primary">
            <Plus size={14} aria-hidden /> New campaign
          </Link>
        }
      />

      <div className="v3-tiles">
        {tiles.map(([tone, label, value, icon]) => (
          <div key={label} className={`v3-t ${tone}`}>
            <div className="k">{icon}{label}</div>
            <div className="v">{value}</div>
          </div>
        ))}
      </div>

      {drafts.length > 0 && (
        <section className="v3-card" style={{ marginBottom: 16 }}>
          <div className="v3-hd">
            <h2>Saved drafts ({drafts.length})</h2>
          </div>
          <div className="bc3-drafts">
            {drafts.map((d) => {
              const af = (d.audience_filter as Record<string, unknown>) ?? {};
              const step = typeof af._current_step === "number" ? Math.min(3, Math.max(0, af._current_step)) : 0;
              const confirming = confirmDeleteId === d.id;
              return (
                <article key={d.id} className="bc3-draft">
                  <div>
                    <h3>{d.name || "Untitled draft"}</h3>
                    <dl>
                      <dt>Template</dt><dd>{d.template_name || "Not chosen yet"}</dd>
                      <dt>Audience</dt><dd style={{ textTransform: "capitalize" }}>{String(af.type ?? "all")}</dd>
                      <dt>Next step</dt><dd>{STEP_LABELS[step]}</dd>
                      <dt>Created</dt>
                      <dd>{new Date(d.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</dd>
                    </dl>
                    <div className="bc3-steps" aria-hidden>
                      {STEP_LABELS.map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}
                    </div>
                  </div>
                  <div className="bc3-act">
                    <button type="button" className="bc3-btn" onClick={() => router.push(`/broadcasts/new?draft=${d.id}`)}>
                      <Play size={13} aria-hidden /> Resume
                    </button>
                    {confirming ? (
                      <div className="bc3-sure">
                        Delete?
                        <button type="button" className="no" onClick={() => setConfirmDeleteId(null)}>No</button>
                        <button type="button" disabled={deletingId === d.id} onClick={() => deleteDraft(d.id)}>
                          {deletingId === d.id ? "…" : "Yes"}
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="bc3-ib" aria-label="Delete draft" onClick={() => setConfirmDeleteId(d.id)}>
                        <Trash2 size={14} aria-hidden />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} campaign{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input
              value={search}
              onChange={(e) => pick(setSearch)(e.target.value)}
              placeholder="Search campaign or template…"
              aria-label="Search campaigns"
            />
          </label>
        </div>

        <div className="v3-tools">
          <div className="v3-pills">
            {pills.map(([id, label, n]) => (
              <button key={id} type="button" aria-pressed={status === id} onClick={() => pick(setStatus)(id)}>
                {label}<b>{n}</b>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="v3-empty">Loading campaigns…</div>
        ) : broadcasts.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>No campaigns yet</b>
            Create your first WhatsApp campaign to reach your contacts at scale.{" "}
            <Link href="/broadcasts/new" style={{ color: "var(--brand-deep)", fontWeight: 600 }}>New campaign</Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">No campaigns match. Clear the search or filters.</div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>Campaign</th><th>Status</th><th className="r">Recipients</th>
                  <th>Delivered</th><th>Read</th><th className="r">Date</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const s = statusInfo(b);
                  const delivered = pct(b.delivered_count, b.total_recipients);
                  const read = pct(b.read_count, b.delivered_count);
                  const when =
                    b.status === "scheduled" && b.scheduled_at
                      ? new Date(b.scheduled_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                      : new Date(b.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
                  const Icon = s.icon === "bad" ? AlertTriangle : s.icon === "sched" ? Clock : s.icon === "live" ? Zap : Send;
                  const open = () => router.push(`/broadcasts/${b.id}`);
                  return (
                    <tr
                      key={b.id}
                      className="bc3-click"
                      tabIndex={0}
                      onClick={open}
                      onKeyDown={(e) => { if (e.key === "Enter") open(); }}
                    >
                      <td>
                        <div className="v3-who">
                          <span className={`bc3-ico ${s.icon === "ok" ? "" : s.icon}`}><Icon size={16} aria-hidden /></span>
                          <div>
                            <b>{b.name}</b>
                            <span className="bc3-tpl">{b.template_name}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`v3-chip ${s.tone}`}>
                          {s.label}
                        </span>
                      </td>
                      <td className="r bc3-num">{b.total_recipients.toLocaleString("en-IN")}</td>
                      <td>
                        {b.total_recipients > 0 && b.sent_count > 0 ? (
                          <div className="bc3-prog"><i><b style={{ width: `${delivered}%` }} /></i><span>{delivered}%</span></div>
                        ) : <span className="bc3-dash">—</span>}
                      </td>
                      <td>
                        {b.delivered_count > 0 ? (
                          <div className="bc3-prog"><i><b className="v" style={{ width: `${read}%` }} /></i><span>{read}%</span></div>
                        ) : <span className="bc3-dash">—</span>}
                      </td>
                      <td className="v3-sub r" style={{ whiteSpace: "nowrap" }}>{when}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="v3-pager">
            <span>{from}–{to} of {filtered.length.toLocaleString("en-IN")}</span>
            <div className="pn">
              <button type="button" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="Previous page">‹</button>
              {Array.from({ length: Math.min(pages, 7) }, (_, i) => Math.max(1, Math.min(cur - 3, pages - 6)) + i).map((n) => (
                <button key={n} type="button" aria-current={n === cur ? "page" : undefined} onClick={() => setPage(n)}>{n}</button>
              ))}
              <button type="button" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page">›</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
