"use client";

// src/v3/leads/clicks.tsx — "Clicks" (/leads/clicks), v3 look.
// Same data as the old page: rows from `lead_events` (Call / WhatsApp taps
// recorded by the tracking script), same filters, same CSV export.

import { useEffect, useMemo, useState } from "react";
import { formatDistanceToNow, format } from "date-fns";
import {
  Loader2, Search, Download, Phone, MessageCircle, MousePointerClick, CheckCircle2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./leads.css";
import { LeadsTabsV3 } from "./leads-tabs";

type Kind = "call_click" | "whatsapp_click";
interface Attribution {
  gclid?: string | null; fbclid?: string | null;
  utm_source?: string | null; utm_medium?: string | null; utm_campaign?: string | null;
  referrer?: string | null; landing_page?: string | null;
}
interface ClickRow {
  id: string; kind: Kind; target: string | null; token: string | null; page_url: string | null;
  attribution: Attribution | null; matched_at: string | null; created_at: string;
  lead_sources: { name: string | null } | null;
}

const RANGES = [7, 30, 90] as const;
const ROW_LIMIT = 1000;
const PER = 10;

type Tone = "ok" | "info" | "wait" | "bad" | "draft";
function adSource(a: Attribution | null): { label: string; tone: Tone } {
  const x = a ?? {};
  const medium = x.utm_medium ?? "";
  const source = x.utm_source ?? "";
  if (x.gclid || (/google/i.test(source) && /cpc|ppc|paid/i.test(medium))) return { label: "Google Ads", tone: "wait" };
  if (x.fbclid || /facebook|instagram|meta|fb|ig/i.test(source)) return { label: "Meta Ads", tone: "info" };
  if (source) return { label: source.slice(0, 24), tone: "draft" };
  if (x.referrer) return { label: "Referral", tone: "draft" };
  return { label: "Direct / organic", tone: "draft" };
}
const siteOf = (url: string | null) => {
  if (!url) return "—";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "—"; }
};
const pathOf = (url: string | null) => {
  if (!url) return "—";
  try { const u = new URL(url); return u.pathname === "/" ? "/" : u.pathname.replace(/\/$/, ""); } catch { return "—"; }
};
function targetLabel(kind: Kind, target: string | null) {
  if (!target) return "—";
  if (kind === "call_click") return target.replace(/^tel:/i, "");
  const m = target.match(/(?:wa\.me\/|phone=)\+?(\d{7,15})/i);
  return m ? `+${m[1]}` : "WhatsApp widget";
}
const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ClicksV3() {
  const supabase = useMemo(() => createClient(), []);
  const [days, setDays] = useState<number>(30);
  const [kind, setKind] = useState<"all" | Kind>("all");
  const [site, setSite] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: number; rows: ClickRow[]; error: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const { data, error } = await supabase
        .from("lead_events")
        .select("id, kind, target, token, page_url, attribution, matched_at, created_at, lead_sources(name)")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(ROW_LIMIT);
      if (cancelled) return;
      setResult({ key: days, rows: (data as unknown as ClickRow[]) ?? [], error: !!error });
    })();
    return () => { cancelled = true; };
  }, [supabase, days]);

  const loading = !result || result.key !== days;
  const rows = useMemo(() => (result && result.key === days ? result.rows : []), [result, days]);
  const sites = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) { const s = siteOf(r.page_url); if (s !== "—") set.add(s); }
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (kind !== "all" && r.kind !== kind) return false;
      if (site !== "all" && siteOf(r.page_url) !== site) return false;
      if (!q) return true;
      return [pathOf(r.page_url), siteOf(r.page_url), targetLabel(r.kind, r.target),
        r.attribution?.utm_campaign, r.attribution?.utm_source, r.lead_sources?.name]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, kind, site, search]);

  const callCount = filtered.filter((r) => r.kind === "call_click").length;
  const waRows = filtered.filter((r) => r.kind === "whatsapp_click");
  const waChats = waRows.filter((r) => r.matched_at).length;
  const waRate = waRows.length ? Math.round((waChats / waRows.length) * 100) : 0;

  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const view = filtered.slice((cur - 1) * PER, cur * PER);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const exportCsv = () => {
    const header = ["Time", "Type", "Number", "Site", "Page", "Source", "Campaign", "Website source", "Became a chat"];
    const out = filtered.map((r) => [
      new Date(r.created_at).toISOString(),
      r.kind === "call_click" ? "Call tap" : "WhatsApp tap",
      targetLabel(r.kind, r.target), siteOf(r.page_url), pathOf(r.page_url),
      adSource(r.attribution).label, r.attribution?.utm_campaign ?? "", r.lead_sources?.name ?? "",
      r.kind === "whatsapp_click" ? (r.matched_at ? "Yes" : "No") : "",
    ]);
    const csv = [header, ...out].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `clicks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const count = (k: "all" | Kind) => (k === "all" ? rows.length : rows.filter((r) => r.kind === k).length);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Call & WhatsApp clicks"
        subtitle="Every tap on a Call now or WhatsApp button on your websites, with the page it happened on and the ad it came from. A tap shows interest, but we do not know who tapped. A WhatsApp tap turns into a lead once the customer sends the message."
        actions={<Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}><Download size={14} /> Export CSV</Button>}
      />
      <LeadsTabsV3 active="clicks" />

      <div className="v3-tiles">
        <div className="v3-t green"><div className="k"><MousePointerClick size={13} aria-hidden />Total taps</div><div className="v">{filtered.length.toLocaleString("en-IN")}</div></div>
        <div className="v3-t rose"><div className="k"><Phone size={13} aria-hidden />Call taps</div><div className="v">{callCount.toLocaleString("en-IN")}</div></div>
        <div className="v3-t teal"><div className="k"><MessageCircle size={13} aria-hidden />WhatsApp taps</div><div className="v">{waRows.length.toLocaleString("en-IN")}</div></div>
        <div className="v3-t violet"><div className="k"><CheckCircle2 size={13} aria-hidden />Became a chat</div><div className="v">{waChats} ({waRate}%)</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} tap{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={search} onChange={(e) => reset(setSearch)(e.target.value)} placeholder="Search page, number, campaign…" aria-label="Search taps" />
          </label>
          {sites.length > 1 && (
            <select className="v3-select" value={site} onChange={(e) => reset(setSite)(e.target.value)} aria-label="Filter by website">
              <option value="all">All websites</option>
              {sites.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <select className="v3-select" value={days} onChange={(e) => reset(setDays)(Number(e.target.value))} aria-label="Time range">
            {RANGES.map((d) => <option key={d} value={d}>Last {d} days</option>)}
          </select>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {([["all", "All"], ["call_click", "Calls"], ["whatsapp_click", "WhatsApp"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => reset(setKind)(k)}>{label}<b>{count(k)}</b></button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} aria-hidden /></div>
        ) : result?.error ? (
          <div className="v3-empty">Could not load clicks. Refresh the page, and check that migration 038 has been run.</div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>
              {rows.length ? "No clicks match this filter" : "No clicks recorded yet"}
            </b>
            {!rows.length && "Add the tracking script from Lead sources to your website. Taps on phone and WhatsApp buttons then show up here automatically."}
          </div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead><tr><th>Time</th><th>Type</th><th>Number</th><th>Website &amp; page</th><th>Source</th><th>Became a chat</th></tr></thead>
              <tbody>
                {view.map((r) => {
                  const src = adSource(r.attribution);
                  const isCall = r.kind === "call_click";
                  return (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <b style={{ fontVariantNumeric: "tabular-nums" }}>{format(new Date(r.created_at), "d MMM, h:mm a")}</b>
                        <div className="v3-sub" style={{ fontSize: 12.5 }}>{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</div>
                      </td>
                      <td><span className={`v3-chip ${isCall ? "bad" : "ok"}`}>{isCall ? "Call" : "WhatsApp"}</span></td>
                      <td className="v3-sub" style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}>{targetLabel(r.kind, r.target)}</td>
                      <td>
                        <b>{siteOf(r.page_url)}</b>
                        <div className="v3-sub ld3-clip" style={{ fontSize: 12.5 }} title={r.page_url ?? undefined}>{pathOf(r.page_url)}</div>
                      </td>
                      <td>
                        <span className={`v3-chip ${src.tone}`}>{src.label}</span>
                        {r.attribution?.utm_campaign && <div className="v3-sub ld3-clip" style={{ fontSize: 12.5, marginTop: 2 }}>{r.attribution.utm_campaign}</div>}
                      </td>
                      <td className="v3-sub">
                        {isCall ? <span title="Calls go through the phone dialer, so we cannot follow them">Cannot track</span>
                          : r.matched_at ? <b style={{ color: "var(--brand-deep)" }}>Yes</b> : "Not yet"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <>
            {rows.length >= ROW_LIMIT && (
              <p className="v3-sub" style={{ textAlign: "center", fontSize: 12, padding: "8px 0 0" }}>
                Showing the latest {ROW_LIMIT} taps in this range. Narrow the time range to see older ones.
              </p>
            )}
            <div className="v3-pager">
              <span>{(cur - 1) * PER + 1}–{Math.min(filtered.length, cur * PER)} of {filtered.length.toLocaleString("en-IN")}</span>
              <div className="pn">
                <button type="button" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="Previous page">‹</button>
                {Array.from({ length: Math.min(pages, 7) }, (_, i) => Math.max(1, Math.min(cur - 3, pages - 6)) + i).map((n) => (
                  <button key={n} type="button" aria-current={n === cur ? "page" : undefined} onClick={() => setPage(n)}>{n}</button>
                ))}
                <button type="button" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page">›</button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
