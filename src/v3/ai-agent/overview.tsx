// src/v3/ai-agent/overview.tsx — AI Ecommerce Agent "Overview", v3 look (design/perfchat-ui-v3/ai-agent.html).
// Server component. Data fetching is copied unchanged from the old src/app/(dashboard)/ai-agent/page.tsx.

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Bot, Package, ShoppingCart, Users, Zap, AlertCircle, CheckCircle2, ChevronRight, BarChart3, Settings,
} from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./ai-agent.css";
import { ShopTabsV3 } from "./shop-tabs";

type Db = Awaited<ReturnType<typeof createClient>>;

async function getAgentConfig(userId: string, supabase: Db) {
  const { data } = await supabase.from("ai_agent_configs").select("*").eq("user_id", userId).single();
  return data;
}

async function getAgentStats(userId: string, supabase: Db) {
  const [products, sessions, orders] = await Promise.all([
    supabase.from("ai_agent_products").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("ai_agent_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("ai_agent_orders").select("total, order_status").eq("user_id", userId).eq("order_status", "confirmed"),
  ]);
  const confirmed = orders.data ?? [];
  return {
    totalProducts: products.count ?? 0,
    totalSessions: sessions.count ?? 0,
    totalOrders: confirmed.length,
    totalRevenue: confirmed.reduce((s, o) => s + Number(o.total), 0),
    currency: "INR",
  };
}

export async function AiAgentOverviewV3() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [config, stats] = await Promise.all([getAgentConfig(user.id, supabase), getAgentStats(user.id, supabase)]);
  const sym = stats.currency === "INR" ? "₹" : stats.currency;

  // No config yet: setup call-to-action
  if (!config) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
        <div className="v3-card ai3-setup">
          <span className="ic"><Bot size={34} aria-hidden /></span>
          <h1>AI Ecommerce Agent</h1>
          <p>Let your customers shop via WhatsApp: product search, cart, and checkout fully automated by AI.</p>
          <Link href="/ai-agent/settings" className="ai3-go"><Zap size={15} aria-hidden /> Set up AI Agent</Link>
        </div>
      </div>
    );
  }

  const scrape = config.scrape_status ?? "pending";
  const embed = config.embed_status ?? "pending";
  const ready = scrape === "done" && embed === "done";
  const stateChip = !config.is_enabled
    ? { cls: "draft", label: "Disabled" }
    : !ready ? { cls: "wait", label: "Setting up…" } : { cls: "ok", label: "Active" };

  const links = [
    { href: "/ai-agent/settings", icon: Settings, tone: "blue", title: "Agent Settings", text: "Brand voice, language, enable/disable, product sync" },
    { href: "/ai-agent/products", icon: Package, tone: "green", title: "Product Catalog", text: `View all ${stats.totalProducts} synced products` },
    { href: "/ai-agent/orders", icon: ShoppingCart, tone: "violet", title: "Orders", text: "View all orders placed through the AI agent" },
    { href: "/ai-agent/conversations", icon: Users, tone: "amber", title: "Conversations", text: "View customer chats handled by the AI agent" },
    { href: "/ai-agent/analytics", icon: BarChart3, tone: "teal", title: "Analytics", text: "Revenue, orders, conversion rates, and product insights" },
  ];

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="AI Ecommerce Agent"
        subtitle={config.store_name}
        actions={<span className={`v3-chip ${stateChip.cls}`}>{stateChip.label}</span>}
      />
      <ShopTabsV3 active="overview" />

      {scrape !== "done" && (
        <div className="ai3-status warn v3-rise">
          <AlertCircle size={18} aria-hidden />
          <div>
            <b>Product catalog not synced yet</b>
            <span>Go to <Link href="/ai-agent/settings">Settings</Link> → Sync Products to import your catalog.</span>
          </div>
        </div>
      )}
      {scrape === "done" && embed !== "done" && (
        <div className="ai3-status info v3-rise">
          <AlertCircle size={18} aria-hidden />
          <span>Embedding products for AI search… This takes a few minutes. Refresh to check status.</span>
        </div>
      )}
      {config.is_enabled && ready && (
        <div className="ai3-status live v3-rise">
          <i className="ai3-dot" aria-hidden />
          <CheckCircle2 size={18} aria-hidden />
          <span>Agent is live, replying to customers on WhatsApp</span>
        </div>
      )}

      <div className="v3-tiles">
        <Link href="/ai-agent/products" className="v3-t green ai3-tile"><div className="k"><Package size={13} aria-hidden />Products</div><div className="v">{stats.totalProducts.toLocaleString()}</div></Link>
        <Link href="/ai-agent/conversations" className="v3-t blue ai3-tile"><div className="k"><Users size={13} aria-hidden />Conversations</div><div className="v">{stats.totalSessions.toLocaleString()}</div></Link>
        <Link href="/ai-agent/orders" className="v3-t violet ai3-tile"><div className="k"><ShoppingCart size={13} aria-hidden />Orders confirmed</div><div className="v">{stats.totalOrders.toLocaleString()}</div></Link>
        <div className="v3-t amber"><div className="k"><Zap size={13} aria-hidden />Revenue</div><div className="v">{sym}{stats.totalRevenue.toLocaleString()}</div></div>
      </div>

      <div className="ai3-links">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="ai3-link">
            <span className={`ic ${l.tone}`}><l.icon size={19} aria-hidden /></span>
            <div><b>{l.title}</b><span>{l.text}</span></div>
            <ChevronRight size={16} className="go" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
