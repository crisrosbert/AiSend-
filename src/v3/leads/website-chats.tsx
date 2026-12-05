"use client";

// src/v3/leads/website-chats.tsx — "Website chats" (/leads/website), v3 look.
// Same data as the old page: conversations with channel='website', and the
// read-only transcript + booking loaded when you open a row. Only markup/CSS changed.

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  Globe, User, Phone, Loader2, Search, AlertCircle, ChevronRight, X, Bot, CalendarCheck, Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useBusiness } from "@/hooks/use-business";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./leads.css";
import { LeadsTabsV3 } from "./leads-tabs";

interface LeadConversation {
  id: string;
  contact_id: string;
  status: string;
  needs_attention: boolean;
  handoff_reason: string | null;
  last_message_text: string | null;
  last_message_at: string | null;
  created_at: string;
  contact: { name: string | null; phone: string | null } | null;
}
interface Message { id: string; sender_type: string; content_text: string | null; created_at: string }
interface Appointment { customer_name: string; customer_phone: string; service: string; status: string }

const PER = 8;
const isNamedLead = (l: LeadConversation) =>
  !!l.contact?.name && !l.contact.name.startsWith("Website Visitor");
const tone6 = (id: string) => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1);

export function WebsiteChatsV3() {
  const supabase = useMemo(() => createClient(), []);
  const { businessId, loading: businessLoading } = useBusiness();
  const [leads, setLeads] = useState<LeadConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "attention">("all");
  const [page, setPage] = useState(1);

  const [active, setActive] = useState<LeadConversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLeads([]); setLoading(false); return; }
      if (businessLoading) return;
      if (!businessId) { setLeads([]); setLoading(false); return; }
      const { data, error } = await supabase
        .from("conversations")
        .select(`id, contact_id, status, needs_attention, handoff_reason,
                 last_message_text, last_message_at, created_at,
                 contact:contacts(name, phone)`)
        .eq("user_id", user.id)
        .eq("business_id", businessId)
        .eq("channel", "website")
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(100);
      if (error) { console.warn("leads query error:", error.message); setLeads([]); }
      else setLeads((data ?? []) as unknown as LeadConversation[]);
    } finally {
      setLoading(false);
    }
  }, [supabase, businessId, businessLoading]);
  useEffect(() => { void load(); }, [load]);

  async function openLead(lead: LeadConversation) {
    setActive(lead);
    setDrawerLoading(true);
    setMessages([]);
    setAppointment(null);
    try {
      const { data: msgs } = await supabase
        .from("messages")
        .select("id, sender_type, content_text, created_at")
        .eq("conversation_id", lead.id)
        .order("created_at", { ascending: true });
      setMessages((msgs ?? []) as Message[]);
      const { data: appt } = await supabase
        .from("agent_appointments")
        .select("customer_name, customer_phone, service, status")
        .eq("conversation_id", lead.id)
        .maybeSingle();
      if (appt) setAppointment(appt as Appointment);
    } finally {
      setDrawerLoading(false);
    }
  }

  // Esc closes the drawer
  useEffect(() => {
    if (!active) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setActive(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [active]);

  const attentionCount = leads.filter((l) => l.needs_attention).length;
  const namedCount = leads.filter(isNamedLead).length;

  const filtered = leads.filter((l) => {
    if (filter === "attention" && !l.needs_attention) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        l.contact?.name?.toLowerCase().includes(q) ||
        l.contact?.phone?.includes(q) ||
        l.last_message_text?.toLowerCase().includes(q)
      );
    }
    return true;
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PER));
  const cur = Math.min(page, pages);
  const rows = filtered.slice((cur - 1) * PER, cur * PER);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Website chats"
        subtitle="Conversations your AI agent handled on your website. The AI answers questions and captures leads automatically. Serious leads continue on WhatsApp."
      />
      <LeadsTabsV3 active="website" />

      <div className="v3-tiles c3">
        <div className="v3-t teal"><div className="k"><Globe size={13} aria-hidden />Total conversations</div><div className="v">{leads.length.toLocaleString("en-IN")}</div></div>
        <div className="v3-t amber"><div className="k"><AlertCircle size={13} aria-hidden />Need attention</div><div className="v">{attentionCount.toLocaleString("en-IN")}</div></div>
        <div className="v3-t green"><div className="k"><Sparkles size={13} aria-hidden />Named leads</div><div className="v">{namedCount.toLocaleString("en-IN")}</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{filtered.length} conversation{filtered.length === 1 ? "" : "s"}</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search leads…" aria-label="Search conversations" />
          </label>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            <button type="button" aria-pressed={filter === "all"} onClick={() => { setFilter("all"); setPage(1); }}>All<b>{leads.length}</b></button>
            <button type="button" aria-pressed={filter === "attention"} onClick={() => { setFilter("attention"); setPage(1); }}>Need attention<b>{attentionCount}</b></button>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} aria-hidden /></div>
        ) : filtered.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>
              {leads.length ? "No conversations match this filter" : "No website leads yet"}
            </b>
            {!leads.length && "When a visitor chats with your AI agent on your website, the conversation appears here."}
          </div>
        ) : (
          <div className="v3-scroll">
            <table className="v3-table">
              <thead><tr><th>Visitor</th><th>Last message</th><th>Status</th><th className="r">When</th><th /></tr></thead>
              <tbody>
                {rows.map((l) => {
                  const named = isNamedLead(l);
                  return (
                    <tr key={l.id} className="ld3-click" tabIndex={0} role="button"
                      onClick={() => openLead(l)}
                      onKeyDown={(e) => e.key === "Enter" && openLead(l)}>
                      <td style={{ width: 240 }}>
                        <div className="v3-who">
                          {named
                            ? <span className={`v3-ava p${tone6(l.id)}`}>{l.contact!.name!.charAt(0).toUpperCase()}</span>
                            : <span className="v3-ava" style={{ background: "var(--soft)", color: "var(--ink-3)" }}><User size={16} aria-hidden /></span>}
                          <div><b>{named ? l.contact!.name : "Anonymous visitor"}</b></div>
                        </div>
                      </td>
                      <td className="v3-sub"><div className="ld3-clip">{l.last_message_text || "No messages"}</div></td>
                      <td>{l.needs_attention ? <span className="v3-chip wait">Needs attention</span> : <span className="v3-chip ok">Handled by AI</span>}</td>
                      <td className="v3-sub r" style={{ whiteSpace: "nowrap" }}>
                        {l.last_message_at ? formatDistanceToNow(new Date(l.last_message_at), { addSuffix: true }) : ""}
                      </td>
                      <td style={{ color: "var(--ink-4)" }}><ChevronRight size={16} aria-hidden /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 && (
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
        )}
      </section>

      {active && (
        <>
          <div className="ld3-scrim" onClick={() => setActive(null)} />
          <aside className="ld3-drawer" role="dialog" aria-modal="true" aria-label="Website conversation">
            <div className="ld3-dh">
              <div>
                <h2>{isNamedLead(active) ? active.contact!.name : "Anonymous visitor"}</h2>
                <span>Website chat · {active.last_message_at ? formatDistanceToNow(new Date(active.last_message_at), { addSuffix: true }) : "no messages"}</span>
              </div>
              <button type="button" onClick={() => setActive(null)} aria-label="Close"><X size={16} /></button>
            </div>

            <div className="ld3-db">
              {appointment ? (
                <div className="ld3-box">
                  <b><CalendarCheck size={14} aria-hidden /> Booking captured</b>
                  <div><User size={12} aria-hidden /> {appointment.customer_name}</div>
                  <div>
                    <Phone size={12} aria-hidden />{" "}
                    <a href={`tel:${appointment.customer_phone}`} style={{ fontFamily: "var(--font-mono)" }}>{appointment.customer_phone}</a>
                  </div>
                  <small>Service: {appointment.service} · Status: {appointment.status}</small>
                </div>
              ) : (
                <div className="ld3-box plain">
                  {isNamedLead(active) ? <><User size={12} aria-hidden /> {active.contact?.name}</> : "No name captured yet. AI conversation only."}
                </div>
              )}
              {active.needs_attention && active.handoff_reason && (
                <div className="ld3-box warn"><AlertCircle size={13} aria-hidden /> {active.handoff_reason}</div>
              )}

              <h3>Conversation (read-only)</h3>
              <div className="ld3-wall">
                {drawerLoading ? (
                  <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin" style={{ color: "var(--brand)" }} aria-hidden /></div>
                ) : messages.length === 0 ? (
                  <p className="ld3-none">No messages</p>
                ) : (
                  messages.map((m, i) => {
                    const visitor = m.sender_type === "customer";
                    const first = i === 0 || (messages[i - 1].sender_type === "customer") !== visitor;
                    return (
                      <div key={m.id} className={`ld3-bub ${visitor ? "in" : "out"}${first ? " first" : ""}`}>
                        {!visitor && <span className="ld3-ai"><Bot size={10} aria-hidden /> AI</span>}
                        {m.content_text}
                        <time>{new Date(m.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</time>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <div className="ld3-df">Read-only. The AI handles website chats. Serious leads continue on WhatsApp.</div>
          </aside>
        </>
      )}
    </div>
  );
}
