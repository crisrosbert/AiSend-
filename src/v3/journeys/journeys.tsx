"use client";

// src/v3/journeys/journeys.tsx — Chat Flows (Journeys) list page, v3 look (design/perfchat-ui-v3/journeys.html).
// All logic is copied unchanged from the old page: list / create (name first) / Live-Draft toggle /
// duplicate / delete, AI Routing switch (businesses.ai_routing_enabled), Catalogue launch cards.
// New: summary tiles, status filter, v3 table, sliding tabs. The canvas / brain / actions pages are the old ones.

import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  Plus, Search, MoreHorizontal, Copy, Edit2, Trash2, Loader2,
  Sparkles, Workflow, FlaskConical, BarChart3, ShoppingBag, Send, Smartphone, UserPlus, Bot, PlugZap, Power, PowerOff,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import type { Journey, JourneyStatus, Trigger } from "@/types/journey";
import { triggerSummary } from "@/types/journey";
import { useBusiness } from "@/hooks/use-business";
import "@/v3/shared/shared-v3.css";
import "./journeys.css";

type TabValue = "yours" | "blueprints" | "routing" | "catalogue" | "test_number";
const TABS: { value: TabValue; label: string }[] = [
  { value: "yours", label: "Your flows" },
  { value: "blueprints", label: "Blueprints" },
  { value: "routing", label: "AI routing" },
  { value: "catalogue", label: "Catalogue" },
  { value: "test_number", label: "Test number" },
];
const DEFAULT_TRIGGER: Trigger = { type: "keyword", keywords: [] };

export function JourneysV3() {
  const router = useRouter();
  const supabase = createClient();
  const { businessId, loading: businessLoading } = useBusiness();
  const [tab, setTab] = useState<TabValue>("yours");
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "draft">("all");
  const [search, setSearch] = useState("");
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  // Naming a journey up front (instead of always creating "Untitled
  // Journey" and letting the user rename it later, which almost nobody
  // did) is what stops the list from filling up with indistinguishable
  // drafts — the audit found ~4 of these with no way to tell them apart.
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [pendingName, setPendingName] = useState("");
  const [usage, setUsage] = useState({
    journey_slots_used: 0,
    journey_slots_limit: 5,
    ai_credits_used: 0,
    ai_credits_limit: 500,
  });

  const fetchJourneys = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      // Fetch journeys; gracefully handle missing table.
      if (businessLoading) return;
      if (!businessId) { setJourneys([]); setLoading(false); return; }

      const { data, error } = await supabase
        .from("journeys")
        .select("*")
        .eq("user_id", user.id)
        .eq("business_id", businessId)
        .order("updated_at", { ascending: false });

      if (error) {
        // Table likely doesn't exist yet — show empty state cleanly
        console.warn("journeys table not yet provisioned:", error.message);
        setJourneys([]);
      } else {
        setJourneys((data ?? []) as Journey[]);
        setUsage((u) => ({ ...u, journey_slots_used: data?.length ?? 0 }));
      }
    } finally {
      setLoading(false);
    }
  }, [supabase, businessId, businessLoading]);

  useEffect(() => { fetchJourneys(); }, [fetchJourneys]);

  // "New Journey" opens the name prompt below; this is what it calls
  // once a name has actually been entered, and routes to the canvas.
  async function handleNewJourney(name: string) {
    setCreating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { toast.error("Sign in required"); setCreating(false); return; }

      const newJourney = {
        user_id: user.id,
        business_id: businessId,
        name,
        status: "draft" as JourneyStatus,
        trigger: DEFAULT_TRIGGER,
        nodes: [],
        edges: [],
      };

      const { data, error } = await supabase
        .from("journeys")
        .insert(newJourney)
        .select()
        .single();

      if (error || !data) {
        // Fallback: still let them into the canvas with a temp ID
        const tempId = `temp_${Date.now()}`;
        toast.warning("Saving locally — run the journeys migration to persist");
        router.push(`/journeys/${tempId}/canvas`);
        return;
      }

      toast.success("Journey created");
      router.push(`/journeys/${data.id}/canvas`);
    } finally {
      setCreating(false);
      setNamePromptOpen(false);
      setPendingName("");
    }
  }

  function openNamePrompt() {
    setPendingName("");
    setNamePromptOpen(true);
  }

  function confirmNamePrompt() {
    const trimmed = pendingName.trim();
    if (!trimmed) return; // Create button is disabled in this case anyway
    handleNewJourney(trimmed);
  }

  async function toggleStatus(journey: Journey) {
    const newStatus: JourneyStatus = journey.status === "active" ? "draft" : "active";
    // Optimistic UI
    setJourneys((prev) => prev.map((j) => (j.id === journey.id ? { ...j, status: newStatus } : j)));

    const { error } = await supabase
      .from("journeys")
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq("id", journey.id);

    if (error) {
      // revert
      setJourneys((prev) => prev.map((j) => (j.id === journey.id ? { ...j, status: journey.status } : j)));
      toast.error("Couldn't change status");
    } else {
      toast.success(newStatus === "active" ? "Journey is now Live" : "Journey is in Draft");
    }
  }

  async function duplicateJourney(journey: Journey) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("journeys")
      .insert({
        user_id: user.id,
        // The original's business, so a copy never quietly moves.
        business_id: journey.business_id ?? businessId,
        name: `${journey.name} (copy)`,
        status: "draft" as JourneyStatus,
        trigger: journey.trigger,
        nodes: journey.nodes,
        edges: journey.edges,
      })
      .select().single();
    if (error || !data) { toast.error("Couldn't duplicate"); return; }
    toast.success("Journey duplicated");
    fetchJourneys();
  }

  async function deleteJourney(journey: Journey) {
    if (!confirm(`Delete "${journey.name}"? This can't be undone.`)) return;
    const { error } = await supabase.from("journeys").delete().eq("id", journey.id);
    if (error) { toast.error("Couldn't delete"); return; }
    toast.success("Journey deleted");
    fetchJourneys();
  }

  const filtered = journeys.filter((j) =>
    !search.trim() || j.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const slotsPercent = Math.round((usage.journey_slots_used / Math.max(usage.journey_slots_limit, 1)) * 100);
  const creditsPercent = Math.round((usage.ai_credits_used / Math.max(usage.ai_credits_limit, 1)) * 100);
  // Bar width is clamped to 100% below so it never overflows its track —
  // but "over limit" (used > limit, e.g. 23/5 journeys) needs a visibly
  // different treatment than merely "near limit" (e.g. 4/5), otherwise
  // both render as the same full amber bar and a user can't tell whether
  // they're about to hit the cap or have already blown well past it.
  const slotsOverLimit = usage.journey_slots_used > usage.journey_slots_limit;
  const creditsOverLimit = usage.ai_credits_used > usage.ai_credits_limit;
  const slotsNearLimit = !slotsOverLimit && slotsPercent >= 80;
  const creditsNearLimit = !creditsOverLimit && creditsPercent >= 80;

  const filtered = journeys.filter((j) => {
    if (search.trim() && !j.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    if (statusFilter === "live") return j.status === "active";
    if (statusFilter === "draft") return j.status !== "active";
    return true;
  });
  const liveCount = journeys.filter((j) => j.status === "active").length;

  const slotsPercent = Math.round((usage.journey_slots_used / Math.max(usage.journey_slots_limit, 1)) * 100);
  const creditsPercent = Math.round((usage.ai_credits_used / Math.max(usage.ai_credits_limit, 1)) * 100);
  const slotsOver = usage.journey_slots_used > usage.journey_slots_limit;
  const creditsOver = usage.ai_credits_used > usage.ai_credits_limit;
  const slotsNear = !slotsOver && slotsPercent >= 80;
  const creditsNear = !creditsOver && creditsPercent >= 80;

  const bar = useRef<HTMLDivElement>(null);
  const slide = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const move = () => {
      const on = bar.current?.querySelector<HTMLElement>("[aria-selected=true]");
      if (on && slide.current) {
        slide.current.style.left = on.offsetLeft + "px";
        slide.current.style.width = on.offsetWidth + "px";
      }
    };
    move();
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [tab]);

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Chat Flows"
        subtitle="Build step-by-step WhatsApp conversations that guide customers on their own."
        actions={
          <Button onClick={openNamePrompt} disabled={creating}>
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} New flow
          </Button>
        }
      />

      <div className="v3-tabs" role="tablist" ref={bar}>
        <span className="v3-slide" ref={slide} />
        {TABS.map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}>
            {t.label}{t.value === "yours" && <span className="c">{journeys.length}</span>}
          </button>
        ))}
      </div>

      {tab === "yours" && (
        <>
          <div className="v3-tiles">
            <div className="v3-t green"><div className="k">Flows</div><div className="v">{usage.journey_slots_used}<small className="jr3-of">/ {usage.journey_slots_limit}</small></div>
              <div className="jr3-meter"><i className={slotsOver ? "bad" : slotsNear ? "warn" : ""} style={{ width: `${Math.min(slotsPercent, 100)}%` }} /></div>
              <div className="s">{slotsOver ? "Over limit" : slotsNear ? "Near limit" : "of your plan"}</div></div>
            <div className="v3-t blue"><div className="k">Live</div><div className="v">{liveCount}</div><div className="s">running now</div></div>
            <div className="v3-t amber"><div className="k">Draft</div><div className="v">{journeys.length - liveCount}</div><div className="s">not live yet</div></div>
            <div className="v3-t violet"><div className="k">AI credits</div><div className="v">{usage.ai_credits_used}<small className="jr3-of">/ {usage.ai_credits_limit}</small></div>
              <div className="jr3-meter"><i className={creditsOver ? "bad" : creditsNear ? "warn" : "vio"} style={{ width: `${Math.min(creditsPercent, 100)}%` }} /></div>
              <div className="s">{creditsOver ? "Over limit" : "this cycle"}{(slotsOver || creditsOver || slotsNear || creditsNear) && <> · <Link href="/billing" className="jr3-up">Upgrade plan →</Link></>}</div></div>
          </div>

          <section className="v3-card">
            <div className="v3-hd">
              <h2>{filtered.length} flow{filtered.length === 1 ? "" : "s"}</h2>
              <label className="v3-search"><Search size={15} aria-hidden /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search flows" aria-label="Search flows" /></label>
            </div>
            <div className="v3-tools">
              <div className="v3-pills">
                {(["all", "live", "draft"] as const).map((s) => (
                  <button key={s} type="button" className="jr3-pill" aria-current={statusFilter === s ? "true" : undefined} onClick={() => setStatusFilter(s)}>
                    {s === "all" ? "All" : s === "live" ? "Live" : "Draft"}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="v3-empty"><Loader2 size={22} className="animate-spin" style={{ margin: "0 auto", color: "var(--brand)" }} /></div>
            ) : filtered.length === 0 ? (
              <div className="v3-empty">
                <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{search || statusFilter !== "all" ? "No flow matches" : "No flows yet"}</b>
                {search || statusFilter !== "all" ? "Clear the search or filter, or create a new one." : "Create your first flow to start automating WhatsApp conversations."}
                {!search && statusFilter === "all" && <div style={{ marginTop: 14 }}><Button onClick={openNamePrompt}><Plus size={14} /> New flow</Button></div>}
              </div>
            ) : (
              <table className="v3-table">
                <thead><tr><th>Name</th><th>Status</th><th>Trigger</th><th>Created by</th><th>Last edited</th><th /></tr></thead>
                <tbody>
                  {filtered.map((j) => {
                    const live = j.status === "active";
                    const updated = j.updated_at ? formatDistanceToNow(new Date(j.updated_at), { addSuffix: true }) : "—";
                    return (
                      <tr key={j.id}>
                        <td>
                          <Link href={`/journeys/${j.id}/canvas`} className="v3-who" style={{ textDecoration: "none", color: "inherit" }}>
                            <span className="jr3-ic"><Workflow size={16} aria-hidden /></span>
                            <b>{j.name}</b>
                          </Link>
                        </td>
                        <td>
                          <button type="button" onClick={() => toggleStatus(j)} className={`jr3-st ${live ? "on" : ""}`} aria-label={live ? "Set to draft" : "Set live"}>
                            {live ? <Power size={12} /> : <PowerOff size={12} />} {live ? "Live" : "Draft"}
                          </button>
                        </td>
                        <td><span className="v3-sub">{triggerSummary(j.trigger)}</span></td>
                        <td><span className="v3-sub">{j.created_by || "You"}</span></td>
                        <td><span className="v3-sub">{updated}</span></td>
                        <td style={{ textAlign: "right" }}>
                          <DropdownMenu>
                            <DropdownMenuTrigger className="jr3-more" aria-label="More actions"><MoreHorizontal size={16} /></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem render={<Link href={`/journeys/${j.id}/canvas`} />}><Edit2 className="size-4" /> Edit</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => duplicateJourney(j)}><Copy className="size-4" /> Duplicate</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onClick={() => deleteJourney(j)}><Trash2 className="size-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}

      {tab === "blueprints" && <Stub title="Blueprints" subtitle="Pre-built flows by industry — coming in Phase 4." icon={<Sparkles size={26} />} />}
      {tab === "routing" && <RoutingPanel journeys={journeys} businessId={businessId} />}
      {tab === "catalogue" && <CataloguePanel />}
      {tab === "test_number" && <Stub title="Test number" subtitle="Send your flow to a test number before going live — coming next." icon={<FlaskConical size={26} />} />}

      {namePromptOpen && (
        <div className="jr3-scrim" onClick={() => !creating && setNamePromptOpen(false)}>
          <div className="jr3-modal" role="dialog" aria-modal="true" aria-labelledby="jr3-nm" onClick={(e) => e.stopPropagation()}>
            <h3 id="jr3-nm">Name your flow</h3>
            <p>Pick something you&rsquo;ll recognize in the list later — you can rename it anytime.</p>
            <input
              autoFocus value={pendingName} maxLength={120} placeholder="e.g. Order confirmation flow" aria-label="Flow name"
              onChange={(e) => setPendingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && pendingName.trim() && !creating) confirmNamePrompt();
                if (e.key === "Escape") setNamePromptOpen(false);
              }}
            />
            <div className="ft">
              <button type="button" className="jr3-btn" onClick={() => setNamePromptOpen(false)} disabled={creating}>Cancel</button>
              <button type="button" className="jr3-btn pri" onClick={confirmNamePrompt} disabled={creating || !pendingName.trim()}>
                {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stub({ title, subtitle, icon }: { title: string; subtitle: string; icon: React.ReactNode }) {
  return (
    <section className="v3-card v3-empty">
      <span className="jr3-bigic">{icon}</span>
      <b style={{ display: "block", color: "var(--ink)", margin: "10px 0 4px" }}>{title}</b>
      {subtitle}
    </section>
  );
}

const LAUNCH_CARDS: { icon: typeof Send; title: string; subtitle: string; badge?: string; href?: string; soon?: boolean }[] = [
  { icon: Send, title: "Launch Broadcast Campaign", subtitle: "Reach your WhatsApp audience with offers, updates and alerts.", href: "/broadcasts/new" },
  { icon: Smartphone, title: "Launch WhatsApp Status Ad", subtitle: "Publish scroll-stopping offers directly to WhatsApp Status.", badge: "SOON", soon: true },
  { icon: UserPlus, title: "Launch Lead Form Ads", subtitle: "Capture high-intent leads and follow up instantly on WhatsApp.", badge: "SOON", soon: true },
  { icon: Bot, title: "Create AI Agent", subtitle: "Qualify leads, answer questions and close sales automatically.", badge: "AI", href: "/agents" },
];

function CataloguePanel() {
  const router = useRouter();
  return (
    <div className="jr3-cat">
      <h2>What would you like to launch?</h2>
      <div className="jr3-launch">
        {LAUNCH_CARDS.map((c) => (
          <button key={c.title} type="button" className={`jr3-lc ${c.soon ? "soon" : ""}`}
            onClick={() => { if (c.soon) { toast("Coming soon"); return; } if (c.href) router.push(c.href); }}>
            <span className="jr3-ic"><c.icon size={18} aria-hidden /></span>
            <span>
              <b>{c.title}{c.badge && <em className={c.badge === "AI" ? "ai" : "soon"}>{c.badge}</em>}</b>
              <small>{c.subtitle}</small>
            </span>
          </button>
        ))}
      </div>

      <section className="v3-card" style={{ marginTop: 16 }}>
        <div className="v3-hd" style={{ alignItems: "flex-start" }}>
          <span className="jr3-ic"><ShoppingBag size={16} aria-hidden /></span>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0 }}>Product catalog</h2>
            <p className="jr3-p">
              Catalogs are created and connected to your WhatsApp number in Meta&apos;s own Commerce Manager — that keeps your product
              data and permissions exactly where Meta expects them, and it&apos;s the same place Meta will send you to fix anything
              that goes wrong with a catalog.
            </p>
          </div>
        </div>
        <div className="v3-tools">
          <a href="https://business.facebook.com/commerce_manager" target="_blank" rel="noopener noreferrer" className="jr3-btn pri"><PlugZap size={14} /> Open Commerce Manager</a>
          <a href="https://www.facebook.com/business/help/158662536425974" target="_blank" rel="noopener noreferrer" className="jr3-btn">How to connect a catalog to WhatsApp (Meta&apos;s guide)</a>
        </div>
        <p className="jr3-p" style={{ padding: "0 8px 8px" }}>
          Once connected, copy the catalog&apos;s ID from Commerce Manager (Settings → Catalog ID) and paste it into a Catalogue / Single
          Product / Multi Product step on the Canvas when you build that part of a flow.
        </p>
      </section>
    </div>
  );
}

function RoutingPanel({ journeys, businessId }: { journeys: Journey[]; businessId: string | null }) {
  const supabase = createClient();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!businessId) { setLoading(false); return; }
      const { data } = await supabase
        .from("businesses")
        .select("ai_routing_enabled")
        .eq("id", businessId)
        .maybeSingle();
      if (!cancelled) {
        setEnabled(Boolean((data as { ai_routing_enabled?: boolean } | null)?.ai_routing_enabled));
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [businessId, supabase]);

  async function toggle() {
    if (!businessId || saving) return;
    const next = !enabled;
    setSaving(true);
    setEnabled(next); // optimistic
    const { error } = await supabase
      .from("businesses")
      .update({ ai_routing_enabled: next })
      .eq("id", businessId);
    if (error) {
      setEnabled(!next);
      toast.error("Couldn't update AI Routing");
    } else {
      toast.success(next ? "AI Routing turned on" : "AI Routing turned off");
    }
    setSaving(false);
  }

  // A journey with no name (or the default placeholder) gives the
  // router nothing to match against, so it's excluded from the count
  // the merchant sees here — same rule the router itself uses.
  const candidates = journeys.filter(
    (j) => j.status === "active" && j.name?.trim() && j.name.trim().toLowerCase() !== "untitled journey",
  );

  const candidates = journeys.filter(
    (j) => j.status === "active" && j.name?.trim() && j.name.trim().toLowerCase() !== "untitled journey",
  );

  return (
    <section className="v3-card jr3-route">
      <div className="v3-hd" style={{ alignItems: "flex-start" }}>
        <span className="jr3-ic"><BarChart3 size={18} aria-hidden /></span>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>{enabled ? "AI routing is on" : "AI routing is off"}</h2>
          <p className="jr3-p">
            When a message doesn&apos;t match any flow&apos;s exact keyword, let AI read it and send it to whichever live flow best
            fits — instead of going straight to your assigned Agent. Off by default, since it spends one AI call on every unmatched message.
          </p>
        </div>
        <button type="button" role="switch" aria-checked={enabled} aria-label="Toggle AI Routing" className="jr3-switch"
          onClick={toggle} disabled={loading || saving || !businessId}><i /></button>
      </div>
      <div className="jr3-cands">
        <small>Flows AI routing can choose between ({candidates.length})</small>
        {candidates.length === 0 ? (
          <p className="jr3-p">No named, live flows yet — give a flow a real name and set it live for it to show up here.</p>
        ) : (
          <div className="jr3-chips">{candidates.map((j) => <span key={j.id}>{j.name}</span>)}</div>
        )}
      </div>
    </section>
  );
}
