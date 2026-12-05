"use client";

// src/v3/leads/leads-list.tsx
//
// The list used by "All leads" and "WhatsApp marketing" (same page, different props).
// v3 look (approved design: design/perfchat-ui-v3/leads.html).
// Data and logic are the SAME as the old page (src/app/(dashboard)/leads/page.tsx):
// same Supabase query, same search, same source filter, same CSV export.
// Only the markup/CSS changed: coloured tiles, one table card, pills, pager.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import { Loader2, Search, Download, Flame, Users, Plug, Repeat, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./leads.css";
import { LeadsTabsV3, type LeadsTabId } from "./leads-tabs";

interface Lead {
  id: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  campaign: string | null;
  ad_headline: string | null;
  interest: string | null;
  status: string | null;
  touchpoints: number | null;
  created_at: string;
}

type Tone = "ok" | "info" | "wait" | "bad" | "draft";
const SOURCE_META: Record<string, { label: string; tone: Tone }> = {
  meta_leadgen:     { label: "Meta Lead Form",     tone: "info" },
  meta_ads:         { label: "Meta Ad → WhatsApp", tone: "info" },
  website_form:     { label: "Website form",       tone: "ok" },
  google_ads:       { label: "Google Ads",         tone: "wait" },
  website_widget:   { label: "Website chatbot",    tone: "ok" },
  website_whatsapp: { label: "Website WhatsApp",   tone: "ok" },
  phone_call:       { label: "Phone call",         tone: "bad" },
  whatsapp:         { label: "WhatsApp Marketing", tone: "ok" },
};
const sourceInfo = (s: string | null) =>
  SOURCE_META[s ?? ""] ?? { label: s ? s.replace(/_/g, " ") : "Other", tone: "draft" as Tone };

const displayName = (l: Lead) =>
  l.name || [l.first_name, l.last_name].filter(Boolean).join(" ") || l.phone || l.email || "Unknown";

const initial = (n: string) => (n.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
// same lead → same colour every time (from the id's characters)
const tone6 = (id: string) => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1);

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const PER = 8;

export interface LeadsListProps {
  tab: LeadsTabId;
  title: string;
  subtitle: string;
  /** only load this source (e.g. "whatsapp"); omit for every source */
  onlySource?: string;
  csvPrefix: string;
  /** 4th tile: all-leads shows "Sources connected", WhatsApp shows "Avg. touchpoints" */
  fourthTile: "sources" | "avg";
  totalLabel: string;
  emptyTitle: string;
  emptyText: ReactNode;
}

export function LeadsList(p: LeadsListProps) {
  const supabase = useMemo(() => createClient(), []);
  const { businessId, loading: businessLoading } = useBusiness();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [hotOnly, setHotOnly] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (businessLoading) return;
    let cancelled = false;
    (async () => {
      let query = supabase
        .from("leads")
        .select(
          "id, name, first_name, last_name, phone, email, source, campaign, ad_headline, interest, status, touchpoints, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      if (p.onlySource) query = query.eq("source", p.onlySource);
      if (businessId) query = query.or(`business_id.eq.${businessId},business_id.is.null`);
      const { data } = await query;
      if (cancelled) return;
      setLeads((data as Lead[]) ?? []);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [supabase, businessId, businessLoading, p.onlySource]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of leads) m.set(l.source ?? "other", (m.get(l.source ?? "other") ?? 0) + 1);
    return m;
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (sourceFilter !== "all" && (l.source ?? "other") !== sourceFilter) return false;
      if (hotOnly && l.status !== "hot") return false;
      if (!q) return true;
      return [displayName(l), l.phone, l.email, l.campaign, l.interest, l.ad_headline]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [leads, search, sourceFilter, hotOnly]);

  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const rows = filtered.slice((cur - 1) * PER, cur * PER);
  const from = filtered.length ? (cur - 1) * PER + 1 : 0;
  const to = Math.min(filtered.length, cur * PER);

  const hotCount = leads.filter((l) => l.status === "hot").length;
  const repeatCount = leads.filter((l) => (l.touchpoints ?? 1) > 1).length;

  const exportCsv = () => {
    const header = ["Date", "Name", "Phone", "Email", "Source", "Campaign", "Interest", "Status", "Touchpoints"];
    const out = filtered.map((l) => [
      new Date(l.created_at).toISOString(), displayName(l), l.phone, l.email,
      sourceInfo(l.source).label, l.campaign, l.interest, l.status, l.touchpoints ?? 1,
    ]);
    const csv = [header, ...out].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.csvPrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const avgTp = leads.length ? Number((leads.reduce((a, l) => a + (l.touchpoints ?? 1), 0) / leads.length).toFixed(1)) : 0;
  const tiles: [string, string, number, ReactNode][] = [
    ["green", p.totalLabel, leads.length, <Users key="u" size={13} aria-hidden />],
    ["rose", "Hot leads", hotCount, <Flame key="f" size={13} aria-hidden />],
    ["violet", "Multi-touch", repeatCount, <Repeat key="r" size={13} aria-hidden />],
    p.fourthTile === "sources"
      ? ["teal", "Sources connected", counts.size, <Plug key="p" size={13} aria-hidden />]
      : ["blue", "Avg. touchpoints", avgTp, <MessageCircle key="m" size={13} aria-hidden />],
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title={p.title}
        subtitle={p.subtitle}
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download size={14} /> Export CSV
          </Button>
        }
      />

      <LeadsTabsV3 active={p.tab} />

      <div className="v3-tiles">
        {tiles.map(([tone, label, n, icon]) => (
          <div key={label} className={`v3-t ${tone}`}>
            <div className="k">{icon}{label}</div>
            <div className="v">{n.toLocaleString("en-IN")}</div>
          </div>
        ))}
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} lead{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input
              value={search}
              onChange={(e) => pick(setSearch)(e.target.value)}
              placeholder="Search name, phone, campaign, interest…"
              aria-label="Search leads"
            />
          </label>
        </div>

        <div className="v3-tools">
          <div className="v3-pills">
            <button type="button" aria-pressed={sourceFilter === "all"} onClick={() => pick(setSourceFilter)("all")}>
              All<b>{leads.length}</b>
            </button>
            {[...Object.keys(SOURCE_META), "other"].filter((s) => counts.has(s)).map((s) => (
              <button key={s} type="button" aria-pressed={sourceFilter === s} onClick={() => pick(setSourceFilter)(s)}>
                {s === "other" ? "Other" : SOURCE_META[s].label}<b>{counts.get(s)}</b>
              </button>
            ))}
            <button type="button" aria-pressed={hotOnly} onClick={() => pick(setHotOnly)(!hotOnly)}>Hot only</button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} aria-hidden />
          </div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">
            {leads.length ? (
              "No leads match. Clear the search or filters."
            ) : (
              <>
                <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{p.emptyTitle}</b>
                {p.emptyText}
              </>
            )}
          </div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead>
                <tr>
                  <th>Lead</th><th>Source</th><th>Interest / campaign</th>
                  <th>Status</th><th>Touchpoints</th><th className="r">Added</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const name = displayName(l);
                  const info = sourceInfo(l.source);
                  const tp = l.touchpoints ?? 1;
                  return (
                    <tr key={l.id}>
                      <td>
                        <div className="v3-who">
                          <span className={`v3-ava p${tone6(l.id)}`}>{initial(name)}</span>
                          <div>
                            <b>
                              {name}
                              {tp > 1 && <span className="ld3-tp">{tp} touchpoints</span>}
                            </b>
                            <small>{l.phone || l.email || ""}</small>
                          </div>
                        </div>
                      </td>
                      <td><span className={`v3-chip ${info.tone}`}>{info.label}</span></td>
                      <td className="v3-sub">{[l.interest, l.campaign || l.ad_headline].filter(Boolean).join(" · ") || "—"}</td>
                      <td>
                        {l.status === "hot" ? <span className="v3-chip bad">Hot</span>
                          : l.status === "warm" ? <span className="v3-chip wait">Warm</span>
                          : <span className="v3-chip info">New</span>}
                      </td>
                      <td>
                        <div className="ld3-prog" title={`${tp} touchpoint${tp === 1 ? "" : "s"}`}>
                          <i><b className={tp > 3 ? "g" : tp > 1 ? "a" : ""} style={{ width: `${Math.min(tp / 6, 1) * 100}%` }} /></i>
                          <span>{tp}</span>
                        </div>
                      </td>
                      <td className="v3-sub r" style={{ whiteSpace: "nowrap" }}>
                        {formatDistanceToNow(new Date(l.created_at), { addSuffix: true })}
                      </td>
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
