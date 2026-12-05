"use client";

// src/v3/recent/recent.tsx — Recent page, v3 look (design/perfchat-ui-v3/recent.html).
// Data logic (messages + broadcasts + automations, latest event per contact, filters,
// search) is copied unchanged from the old src/app/(dashboard)/recent/page.tsx.
// New: rows are grouped under Today / Yesterday / Earlier, coloured icon chips, pager.
// Not included: "Pinned" and "Continue where you stopped" (no data behind them yet).

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  Search, Loader2, Phone, MessageSquare, Megaphone, Bot,
  User, Clock, ChevronRight, Zap,
} from "lucide-react";
import { formatDistanceToNow, isToday, isYesterday } from "date-fns";
import { useBusiness } from "@/hooks/use-business";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./recent.css";

const PAGE_SIZE = 25;

// One "event" per contact — the most recent thing that happened to them.
type EventSource = "user_message" | "agent_message" | "bot_message" | "broadcast" | "automation";

interface RecentRow {
  contact_id: string;
  contact_name: string | null;
  contact_phone: string;
  event_source: EventSource;
  event_label: string;   // the human-readable line like "Send Brochure"
  event_kind: "USER" | "SYSTEM"; // shown in subtitle prefix
  event_time: string;    // ISO timestamp
  conversation_id?: string | null;
}

const KIND_STYLES: Record<EventSource, { cls: string; icon: typeof MessageSquare; word: string }> = {
  user_message:  { cls: "chat", icon: MessageSquare, word: "Customer" },
  agent_message: { cls: "team", icon: User, word: "Team" },
  bot_message:   { cls: "bot", icon: Bot, word: "AI agent" },
  broadcast:     { cls: "send", icon: Megaphone, word: "Campaign" },
  automation:    { cls: "flow", icon: Zap, word: "Automation" },
};
const FILTERS: { value: "all" | EventSource | "USER" | "SYSTEM"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "USER", label: "User Actions" },
  { value: "SYSTEM", label: "System Events" },
];

// Minimal shapes for the joined rows returned by Supabase. Nested relations
// can come back as either a single object or an array, so accept both.
type ContactRel = { id: string; name: string | null; phone: string } | null;
type MaybeArray<T> = T | T[] | null;

interface MessageRow {
  conversation_id: string;
  sender_type: string;
  content_type: string | null;
  content_text: string | null;
  template_name: string | null;
  created_at: string;
  conversations: MaybeArray<{ id: string; user_id: string; contact_id: string; contacts: ContactRel }>;
}

interface BroadcastRow {
  contact_id: string;
  sent_at: string | null;
  delivered_at: string | null;
  status: string | null;
  contacts: ContactRel;
  broadcasts: MaybeArray<{ user_id: string; name: string | null }>;
}

interface AutomationRow {
  contact_id: string;
  trigger_event: string | null;
  created_at: string;
  status: string | null;
  contacts: ContactRel;
  automations: MaybeArray<{ name: string | null }>;
}

// Collapse a possibly-array relation to a single record.
function one<T>(rel: MaybeArray<T>): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? rel[0] ?? null : rel;
}

export function RecentV3() {
  const supabase = createClient();
  const { businessId, loading: businessLoading } = useBusiness();
  const [rows, setRows] = useState<RecentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<typeof FILTERS[number]["value"]>("all");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setRows([]); setLoading(false); return; }

      // 1. Fetch latest 200 messages with conversation+contact joined
      const { data: messages } = await supabase
        .from("messages")
        .select(`
          conversation_id, sender_type, content_type, content_text,
          template_name, created_at,
          conversations!inner ( id, user_id, contact_id,
            contacts ( id, name, phone )
          )
        `)
        .eq("conversations.user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(200);

      // 2. Fetch latest broadcast recipients
      const { data: broadcasts } = await supabase
        .from("broadcast_recipients")
        .select(`
          contact_id, sent_at, delivered_at, status,
          contacts ( id, name, phone ),
          broadcasts!inner ( user_id, name )
        `)
        .eq("broadcasts.user_id", user.id)
        .not("sent_at", "is", null)
        .order("sent_at", { ascending: false })
        .limit(200);

      // 3. Fetch latest automation logs
      const { data: automations } = await supabase
        .from("automation_logs")
        .select(`
          contact_id, trigger_event, created_at, status,
          contacts ( id, name, phone ),
          automations ( name )
        `)
        .eq("user_id", user.id)
        .eq("business_id", businessId)
        .not("contact_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(200);

      // —— Build candidate events from all three sources ——
      const events: RecentRow[] = [];

      (messages as MessageRow[] | null)?.forEach((m) => {
        const contact = one(one(m.conversations)?.contacts ?? null);
        if (!contact) return;
        const isCustomer = m.sender_type === "customer";
        const isBot = m.sender_type === "bot";
        let label = "Sent message";
        if (m.content_type === "template" && m.template_name) {
          label = `Template: ${m.template_name}`;
        } else if (m.content_type === "image") label = "Sent image";
        else if (m.content_type === "document") label = "Sent document";
        else if (m.content_type === "audio") label = "Sent voice note";
        else if (m.content_type === "video") label = "Sent video";
        else if (m.content_text) label = m.content_text.length > 40
          ? m.content_text.slice(0, 40) + "…"
          : m.content_text;

        events.push({
          contact_id: contact.id,
          contact_name: contact.name,
          contact_phone: contact.phone,
          event_source: isCustomer ? "user_message" : isBot ? "bot_message" : "agent_message",
          event_label: label,
          event_kind: isCustomer ? "USER" : "SYSTEM",
          event_time: m.created_at,
          conversation_id: m.conversation_id,
        });
      });

      (broadcasts as BroadcastRow[] | null)?.forEach((b) => {
        const contact = one(b.contacts);
        if (!contact) return;
        events.push({
          contact_id: contact.id,
          contact_name: contact.name,
          contact_phone: contact.phone,
          event_source: "broadcast",
          event_label: `Broadcast: ${one(b.broadcasts)?.name || "Campaign"}`,
          event_kind: "SYSTEM",
          event_time: b.sent_at || b.delivered_at || new Date().toISOString(),
        });
      });

      (automations as AutomationRow[] | null)?.forEach((a) => {
        const contact = one(a.contacts);
        if (!contact) return;
        events.push({
          contact_id: contact.id,
          contact_name: contact.name,
          contact_phone: contact.phone,
          event_source: "automation",
          event_label: `Flow: ${one(a.automations)?.name || a.trigger_event || "Automation"}`,
          event_kind: "SYSTEM",
          event_time: a.created_at,
        });
      });

      // Keep only the latest event PER contact
      const byContact = new Map<string, RecentRow>();
      events
        .sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime())
        .forEach((ev) => {
          if (!byContact.has(ev.contact_id)) byContact.set(ev.contact_id, ev);
        });

      const allRows = Array.from(byContact.values());
      setTotalCount(allRows.length);
      setRows(allRows);
    } catch (err) {
      console.error("Recent load error:", err);
      toast.error("Failed to load recent activity");
    } finally {
      setLoading(false);
    }
  }, [supabase, businessId, businessLoading]);

  useEffect(() => { load(); }, [load]);

  // Client-side filter + paginate
  const filtered = useMemo(() => {
    let r = rows;
    if (filter === "USER" || filter === "SYSTEM") {
      r = r.filter((x) => x.event_kind === filter);
    } else if (filter !== "all") {
      r = r.filter((x) => x.event_source === filter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      r = r.filter((x) =>
        (x.contact_name || "").toLowerCase().includes(q) ||
        x.contact_phone.toLowerCase().includes(q) ||
        x.event_label.toLowerCase().includes(q)
      );
    }
    return r;
  }, [rows, filter, search]);

  const paged = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const hasNext = (page + 1) * PAGE_SIZE < filtered.length;

  const dayOf = (iso: string) => {
    const d = new Date(iso);
    return isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : "Earlier";
  };
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageNums = Array.from({ length: Math.min(pages, 5) }, (_, i) => Math.max(0, Math.min(page - 2, pages - 5)) + i);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Recent"
        subtitle="Latest activity across all your contacts: messages, broadcasts, and bot flows."
        actions={
          <span className="rc3-count"><Clock size={14} aria-hidden /> {totalCount.toLocaleString("en-IN")} active contacts</span>
        }
      />

      <section className="v3-card">
        <div className="v3-hd">
          <h2>Latest per contact</h2>
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Search name, phone, or activity..." aria-label="Search activity" />
          </label>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {FILTERS.map((f) => (
              <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => { setFilter(f.value); setPage(0); }}>{f.label}</button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} />
            <p className="mt-2 text-sm" style={{ color: "var(--ink-3)" }}>Loading activity...</p>
          </div>
        ) : paged.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{search || filter !== "all" ? "No matching activity" : "No recent activity yet"}</b>
            {search || filter !== "all" ? "Try changing the search or filter." : "Activity from messages, broadcasts, and automations will appear here."}
          </div>
        ) : (
          <div className="rc3-feed">
            {paged.map((row, i) => {
              const style = KIND_STYLES[row.event_source];
              const Icon = style.icon;
              const name = row.contact_name || row.contact_phone;
              const day = dayOf(row.event_time);
              const newDay = i === 0 || dayOf(paged[i - 1].event_time) !== day;
              return (
                <div key={row.contact_id}>
                  {newDay && <div className="rc3-group">{day}</div>}
                  <Link href={`/inbox${row.conversation_id ? `?c=${row.conversation_id}` : ""}`} className="rc3-item">
                    <span className={`rc3-ic ${style.cls}`}><Icon size={16} aria-hidden /></span>
                    <div className="w">
                      <b>
                        <span className="nm">{name}</span>
                        {row.contact_name && <em><Phone size={10} aria-hidden /> {row.contact_phone}</em>}
                        <span className="tm">{formatDistanceToNow(new Date(row.event_time), { addSuffix: true })}</span>
                      </b>
                      <p><i className={style.cls}>{style.word}</i> {row.event_label}</p>
                    </div>
                    <ChevronRight size={16} className="go" aria-hidden />
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="v3-pager">
            <span>{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
            <div className="pn">
              <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} aria-label="Previous page">‹</button>
              {pageNums.map((n) => (
                <button key={n} type="button" aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)}>{n + 1}</button>
              ))}
              <button type="button" disabled={!hasNext} onClick={() => setPage((p) => p + 1)} aria-label="Next page">›</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
