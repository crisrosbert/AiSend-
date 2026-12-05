// src/v3/ai-agent/conversations.tsx — Conversations, v3 look. Server component.
// Same query, filters (?filter=&search=) and stats as the old page; expandable thread = existing ChatThread.

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Search, ShoppingCart, AlertTriangle, ExternalLink } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import { ChatThread } from "@/app/(dashboard)/ai-agent/conversations/chat-thread";
import "@/v3/shared/shared-v3.css";
import "./ai-agent.css";
import { ShopTabsV3 } from "./shop-tabs";

interface Message { role: "user" | "assistant"; content: string; timestamp?: string }
interface CartItem { productId: string; productName: string; price: number; quantity: number }
interface CartState { items?: CartItem[]; [key: string]: unknown }
interface Session {
  id: string; contact_phone: string; messages: Message[]; cart: CartState | null;
  needs_human: boolean; created_at: string; updated_at: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatPhone = (p: string) =>
  p.startsWith("91") && p.length === 12 ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : p.startsWith("+") ? p : `+${p}`;
function timeAgo(iso: string) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d ago` : formatDate(iso);
}
const isActive = (s: Session) => Date.now() - new Date(s.updated_at).getTime() < 24 * 60 * 60 * 1000;
const cartCount = (c: CartState | null) =>
  !c || !Array.isArray(c.items) ? 0 : c.items.reduce((n, i) => n + (i.quantity || 1), 0);

export async function AiAgentConversationsV3({ searchParams }: { searchParams: Promise<{ filter?: string; search?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: sessions, error } = await supabase
    .from("ai_agent_sessions").select("*").eq("user_id", user.id).order("updated_at", { ascending: false });

  if (error) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10">
        <PageHead title="Conversations" subtitle="Could not load conversations" />
        <ShopTabsV3 active="conversations" />
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Failed to load conversations</b>
          {error.message}
          <div style={{ marginTop: 12 }}><Link href="/ai-agent" className="ai3-btn">Back to AI Agent</Link></div>
        </div>
      </div>
    );
  }

  const all = (sessions ?? []) as Session[];
  const filter = params.filter || "all";
  const q = (params.search || "").toLowerCase().trim();
  const resolved = all.filter((s) => !s.needs_human && !isActive(s));

  let list = all;
  if (filter === "active") list = list.filter(isActive);
  else if (filter === "needs_human") list = list.filter((s) => s.needs_human);
  else if (filter === "resolved") list = resolved;
  if (q) {
    list = list.filter((s) =>
      s.contact_phone.includes(q) || formatPhone(s.contact_phone).toLowerCase().includes(q) ||
      (s.messages ?? []).some((m) => m.content.toLowerCase().includes(q)));
  }

  const activeToday = all.filter(isActive).length;
  const needsHuman = all.filter((s) => s.needs_human).length;
  const totalMessages = all.reduce((n, s) => n + (s.messages ?? []).length, 0);

  const pills = [
    { key: "all", label: "All", n: all.length },
    { key: "active", label: "Active", n: activeToday },
    { key: "needs_human", label: "Needs human", n: needsHuman },
    { key: "resolved", label: "Resolved", n: resolved.length },
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead title="Conversations" subtitle="Monitor and manage AI agent customer chats" />
      <ShopTabsV3 active="conversations" />

      <div className="v3-tiles">
        <div className="v3-t green"><div className="k">Conversations</div><div className="v">{all.length}</div><div className="s">all time</div></div>
        <div className="v3-t blue"><div className="k">Active today</div><div className="v">{activeToday}</div><div className="s">in last 24h</div></div>
        <div className="v3-t amber"><div className="k">Needs human</div><div className="v">{needsHuman}</div><div className="s">waiting for you</div></div>
        <div className="v3-t violet"><div className="k">Messages</div><div className="v">{totalMessages.toLocaleString("en-IN")}</div><div className="s">total</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd">
          <h2>{list.length} conversation{list.length === 1 ? "" : "s"}</h2>
          <form action="/ai-agent/conversations" method="GET" className="v3-search">
            <input type="hidden" name="filter" value={filter} />
            <Search size={15} aria-hidden />
            <input type="text" name="search" defaultValue={q} placeholder="Search phone or message..." aria-label="Search conversations" />
          </form>
        </div>
        <div className="v3-tools">
          <div className="v3-pills">
            {pills.map((p) => (
              <Link key={p.key} href={`/ai-agent/conversations?filter=${p.key}${q ? `&search=${encodeURIComponent(q)}` : ""}`}
                className="ai3-pill" aria-current={filter === p.key ? "true" : undefined}>
                {p.label}<b>{p.n}</b>
              </Link>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{all.length === 0 ? "No conversations yet" : "No matching conversations"}</b>
            {all.length === 0 ? "Customer chats will appear here once the AI agent starts replying." : "Try a different filter or search term."}
          </div>
        ) : (
          <div className="ai3-orders">
            {list.map((s, idx) => {
              const msgs = s.messages ?? [];
              const last = msgs[msgs.length - 1];
              const cc = cartCount(s.cart);
              return (
                <article key={s.id} className="ai3-order">
                  <div className="ai3-conv">
                    <span className={`v3-ava p${(idx % 6) + 1}`}>{s.contact_phone.slice(-2)}</span>
                    <div className="cm">
                      <div className="cr">
                        <a href={`https://wa.me/${s.contact_phone}`} target="_blank" rel="noopener noreferrer" className="ph">
                          {formatPhone(s.contact_phone)} <ExternalLink size={12} aria-hidden />
                        </a>
                        {s.needs_human && <span className="v3-chip wait"><AlertTriangle size={11} aria-hidden /> Needs human</span>}
                        {cc > 0 && <span className="v3-chip ok"><ShoppingCart size={11} aria-hidden /> {cc} {cc === 1 ? "item" : "items"} in cart</span>}
                        {isActive(s) && <span className="v3-chip info">Active</span>}
                      </div>
                      {last && (
                        <p className="lm"><b>{last.role === "user" ? "Customer" : "Agent"}:</b> {last.content}</p>
                      )}
                    </div>
                    <div className="ct">
                      <b>{timeAgo(s.updated_at)}</b>
                      <small>{msgs.length} {msgs.length === 1 ? "message" : "messages"}</small>
                    </div>
                  </div>
                  <div className="ai3-thread"><ChatThread messages={msgs} sessionId={s.id} /></div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
