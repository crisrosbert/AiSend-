"use client";

// src/v3/campaign-agent/campaign-list.tsx — AI Campaigns list, v3 look (design/perfchat-ui-v3/campaign-agent.html).
// Same query as the old page (campaign_agents, latest 100). New: hero strip, coloured tiles,
// table with search + status pills + pager, live dot on running campaigns.
// The 4-step "new campaign" wizard and the detail page are still the old ones.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Sparkles, Search } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./campaign.css";

interface Row {
  id: string; name: string; status: string; est_contacts: number; est_cost: number;
  error: string | null; launched_at: string;
}
type Tone = "ok" | "wait" | "bad" | "info" | "draft";
const STATUS: Record<string, { tone: Tone; label: string }> = {
  running: { tone: "ok", label: "Running" },
  paused: { tone: "wait", label: "Paused" },
  completed: { tone: "info", label: "Completed" },
  cancelled: { tone: "draft", label: "Cancelled" },
  failed: { tone: "bad", label: "Failed" },
};
const PER = 8;
const inr = (n: number) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function CampaignListV3() {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let live = true;
    supabase
      .from("campaign_agents")
      .select("id, name, status, est_contacts, est_cost, error, launched_at")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (!live) return;
        if (error) toast.error(error.message);
        setRows((data ?? []) as Row[]);
        setLoading(false);
      });
    return () => { live = false; };
  }, [supabase]);

  const n = (s: string) => rows.filter((r) => r.status === s).length;
  const running = n("running");
  const filtered = rows.filter((r) => (st === "all" || r.status === st) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const view = filtered.slice((cur - 1) * PER, cur * PER);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="AI Campaigns"
        subtitle="Describe your goal. The agent writes the messages, gets them approved and sends the follow-ups."
        live={running > 0 ? { label: `${running} running` } : undefined}
        actions={<Button render={<Link href="/campaign-agent/new" />}><Plus size={14} /> New AI campaign</Button>}
      />

      <div className="ca3-hero v3-rise">
        <span className="ic"><Sparkles size={22} aria-hidden /></span>
        <div>
          <b>Goal in, campaign out</b>
          <p>Type what you want to promote. The agent drafts the broadcast and follow-ups for you to review, then runs them.</p>
        </div>
        <Button className="go" render={<Link href="/campaign-agent/new" />}><Sparkles size={14} /> Start</Button>
      </div>

      <div className="v3-tiles c3">
        <div className="v3-t violet"><div className="k">AI campaigns</div><div className="v">{rows.length.toLocaleString("en-IN")}</div></div>
        <div className="v3-t green"><div className="k">Running now</div><div className="v">{running.toLocaleString("en-IN")}</div></div>
        <div className="v3-t blue"><div className="k">Completed</div><div className="v">{n("completed").toLocaleString("en-IN")}</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} campaign{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search campaigns..." aria-label="Search campaigns" />
          </label>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            <button type="button" aria-pressed={st === "all"} onClick={() => { setSt("all"); setPage(1); }}>All<b>{rows.length}</b></button>
            {Object.keys(STATUS).filter((k) => n(k) > 0).map((k) => (
              <button key={k} type="button" aria-pressed={st === k} onClick={() => { setSt(k); setPage(1); }}>{STATUS[k].label}<b>{n(k)}</b></button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="v3-empty">Loading…</p>
        ) : rows.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", fontSize: 15 }}>No AI campaigns yet</b>
            Type what you want to promote and the agent drafts the broadcast and follow-ups for you to review.
            <div style={{ marginTop: 12 }}><Button render={<Link href="/campaign-agent/new" />}><Sparkles size={14} /> Create your first</Button></div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">No campaigns match. Clear the search or filter.</div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead><tr><th>Campaign</th><th>Contacts</th><th>Est. cost</th><th>Launched</th><th>Status</th></tr></thead>
              <tbody>
                {view.map((r) => {
                  const s = STATUS[r.status] ?? STATUS.completed;
                  return (
                    <tr key={r.id} className="ca3-row">
                      <td>
                        <Link href={`/campaign-agent/${r.id}`} className="ca3-name">
                          {r.status === "running" && <i className="ca3-live" aria-hidden />}
                          <b>{r.name}</b>
                          {r.error && <small>{r.error}</small>}
                        </Link>
                      </td>
                      <td className="v3-sub">{r.est_contacts.toLocaleString("en-IN")}</td>
                      <td className="v3-sub">{inr(r.est_cost)}</td>
                      <td className="v3-sub" style={{ whiteSpace: "nowrap" }}>{new Date(r.launched_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                      <td><span className={`v3-chip ${s.tone}`}>{s.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > PER && (
          <div className="v3-pager">
            <span>{(cur - 1) * PER + 1}–{Math.min(filtered.length, cur * PER)} of {filtered.length}</span>
            <div className="pn">
              <button type="button" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="Previous page">‹</button>
              {Array.from({ length: Math.min(pages, 7) }, (_, i) => Math.max(1, Math.min(cur - 3, pages - 6)) + i).map((k) => (
                <button key={k} type="button" aria-current={k === cur ? "page" : undefined} onClick={() => setPage(k)}>{k}</button>
              ))}
              <button type="button" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page">›</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
