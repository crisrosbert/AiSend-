"use client";

// src/v3/bookings/bookings.tsx — Bookings & Leads page, v3 look (design/perfchat-ui-v3/bookings.html).
// Data and actions are the SAME as the old page: rows from agent_appointments,
// status change (Confirm / Cancel) saved with the same update. Added: table + pager,
// a detail drawer, and CSV export.

import { useCallback, useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { Loader2, Search, Download, X, MessageSquare, CheckCircle2, XCircle, Phone, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./bookings.css";

interface Appointment {
  id: string;
  customer_name: string;
  customer_phone: string;
  service: string;
  appointment_at: string | null;
  notes: string | null;
  status: string;
  conversation_id: string | null;
  created_at: string;
}

type Tone = "ok" | "wait" | "bad" | "info" | "draft";
const STATUS: Record<string, { label: string; tone: Tone }> = {
  requested: { label: "New request", tone: "wait" },
  confirmed: { label: "Confirmed", tone: "ok" },
  completed: { label: "Completed", tone: "info" },
  cancelled: { label: "Cancelled", tone: "bad" },
  no_show: { label: "No show", tone: "draft" },
};
const meta = (s: string) => STATUS[s] ?? STATUS.requested;
const PER = 8;
const tone6 = (id: string) => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1);
const initials = (n: string) => (n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const csvCell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function BookingsV3() {
  const supabase = useMemo(() => createClient(), []);
  const { businessId, loading: businessLoading } = useBusiness();
  const [rows, setRows] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Appointment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setRows([]); setLoading(false); return; }
      if (businessLoading) return;
      if (!businessId) { setRows([]); setLoading(false); return; }
      const { data, error } = await supabase
        .from("agent_appointments")
        .select("*")
        .eq("tenant_id", user.id)
        .eq("business_id", businessId)
        .order("created_at", { ascending: false });
      if (error) { console.warn("agent_appointments not available:", error.message); setRows([]); }
      else setRows((data ?? []) as Appointment[]);
    } finally {
      setLoading(false);
    }
  }, [supabase, businessId, businessLoading]);
  useEffect(() => { void load(); }, [load]);

  async function updateStatus(id: string, next: string) {
    const { error } = await supabase
      .from("agent_appointments")
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { toast.error("Could not update the booking"); return; }
    setRows((prev) => prev.map((a) => (a.id === id ? { ...a, status: next } : a)));
    setOpen((o) => (o && o.id === id ? { ...o, status: next } : o));
    toast.success(`Marked as ${meta(next).label.toLowerCase()}`);
  }

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  const count = (s: string) => rows.filter((a) => a.status === s).length;
  const filtered = rows.filter((a) => {
    if (status !== "all" && a.status !== status) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return a.customer_name?.toLowerCase().includes(q) || a.customer_phone?.includes(q) || a.service?.toLowerCase().includes(q);
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const view = filtered.slice((cur - 1) * PER, cur * PER);

  const exportCsv = () => {
    const header = ["Requested", "Appointment", "Name", "Phone", "Service", "Status", "Notes"];
    const out = filtered.map((a) => [a.created_at, a.appointment_at ?? "", a.customer_name, a.customer_phone, a.service, meta(a.status).label, a.notes ?? ""]);
    const csv = [header, ...out].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const l = document.createElement("a");
    l.href = url; l.download = `bookings-${new Date().toISOString().slice(0, 10)}.csv`; l.click();
    URL.revokeObjectURL(url);
  };

  const pills: [string, string, number][] = [
    ["all", "All", rows.length],
    ...Object.keys(STATUS).map((k): [string, string, number] => [k, STATUS[k].label, count(k)]),
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Bookings & Leads"
        subtitle="Appointment requests collected by your AI agents on WhatsApp and your website."
        actions={<Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}><Download size={14} /> Export</Button>}
      />

      <div className="v3-tiles">
        <div className="v3-t amber"><div className="k">New requests</div><div className="v">{count("requested")}</div><div className="s">need a reply</div></div>
        <div className="v3-t green"><div className="k">Confirmed</div><div className="v">{count("confirmed")}</div><div className="s">upcoming</div></div>
        <div className="v3-t blue"><div className="k">Completed</div><div className="v">{count("completed")}</div></div>
        <div className="v3-t rose"><div className="k">Cancelled / no show</div><div className="v">{count("cancelled") + count("no_show")}</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} booking{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by name, phone, or service..." aria-label="Search bookings" />
          </label>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {pills.map(([k, label, n]) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => { setStatus(k); setPage(1); }}>{label}<b>{n}</b></button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} aria-hidden /></div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{rows.length ? "No bookings match" : "No bookings yet"}</b>
            {rows.length ? "Try another filter." : "When your AI agent captures a consultation request, it appears here automatically."}
          </div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead><tr><th>Date</th><th>Customer</th><th>Service</th><th>Status</th><th className="r">Requested</th></tr></thead>
              <tbody>
                {view.map((a) => {
                  const when = a.appointment_at ? new Date(a.appointment_at) : null;
                  const s = meta(a.status);
                  return (
                    <tr key={a.id} className="bk3-row" tabIndex={0} role="button" onClick={() => setOpen(a)} onKeyDown={(e) => e.key === "Enter" && setOpen(a)}>
                      <td>
                        {when ? (
                          <div className="v3-who">
                            <span className="bk3-when"><b>{when.getDate()}</b><small>{format(when, "MMM")}</small></span>
                            <div><b>{format(when, "h:mm a")}</b><small style={{ fontFamily: "inherit" }}>{format(when, "EEEE")}</small></div>
                          </div>
                        ) : <span className="v3-sub">Time not set</span>}
                      </td>
                      <td>
                        <div className="v3-who">
                          <span className={`v3-ava p${tone6(a.id)}`}>{initials(a.customer_name)}</span>
                          <div><b>{a.customer_name}</b><small>{a.customer_phone}</small></div>
                        </div>
                      </td>
                      <td>{a.service}</td>
                      <td><span className={`v3-chip ${s.tone}`}>{s.label}</span></td>
                      <td className="v3-sub r" style={{ whiteSpace: "nowrap" }}>{formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="v3-pager">
            <span>{(cur - 1) * PER + 1}–{Math.min(filtered.length, cur * PER)} of {filtered.length}</span>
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

      {open && (
        <>
          <div className="bk3-scrim" onClick={() => setOpen(null)} />
          <aside className="bk3-drawer" role="dialog" aria-modal="true" aria-label="Booking details">
            <div className="bk3-dh">
              <div><h2>{open.customer_name}</h2><span>{open.service}</span></div>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="bk3-db">
              <dl>
                <dt>Phone</dt><dd><a href={`tel:${open.customer_phone}`} style={{ fontFamily: "var(--font-mono)" }}><Phone size={12} /> {open.customer_phone}</a></dd>
                <dt>Service</dt><dd>{open.service}</dd>
                <dt>Appointment</dt><dd>{open.appointment_at ? format(new Date(open.appointment_at), "d MMM yyyy, h:mm a") : "Time not set. Follow up to confirm."}</dd>
                <dt>Status</dt><dd><span className={`v3-chip ${meta(open.status).tone}`}>{meta(open.status).label}</span></dd>
                <dt>Requested</dt><dd>{formatDistanceToNow(new Date(open.created_at), { addSuffix: true })}</dd>
                <dt>Notes</dt><dd>{open.notes || "—"}</dd>
              </dl>
              <h3>Change status</h3>
              <div className="bk3-st">
                {Object.keys(STATUS).map((k) => (
                  <button key={k} type="button" className={open.status === k ? "on" : ""} onClick={() => open.status !== k && updateStatus(open.id, k)}>
                    {STATUS[k].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="bk3-df">
              <a className="bk3-wa" href={`https://wa.me/${open.customer_phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer">
                <MessageSquare size={14} /> WhatsApp
              </a>
              {open.status === "requested" && (
                <button type="button" className="bk3-ok" onClick={() => updateStatus(open.id, "confirmed")}><CheckCircle2 size={14} /> Confirm</button>
              )}
              {open.status !== "cancelled" && open.status !== "completed" && (
                <button type="button" className="bk3-no" onClick={() => updateStatus(open.id, "cancelled")}><XCircle size={14} /> Cancel booking</button>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
