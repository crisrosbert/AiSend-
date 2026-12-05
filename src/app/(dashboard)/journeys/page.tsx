"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  Plus, Search, MoreHorizontal, Copy, Edit2, Trash2, Loader2,
  Sparkles, Workflow, FlaskConical, Phone, BarChart3,
  AlertCircle, Power, PowerOff,
  ShoppingBag, Send, Smartphone, UserPlus, Bot, PlugZap,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { Journey, JourneyStatus, Trigger } from "@/types/journey";
import { triggerSummary } from "@/types/journey";
import { useBusiness } from "@/hooks/use-business";
import { JourneysV3 } from "@/v3/journeys/journeys";

type TabValue = "yours" | "blueprints" | "routing" | "catalogue" | "test_number";

const TABS: { value: TabValue; label: string; icon: typeof Workflow }[] = [
  { value: "yours",       label: "Your Journeys", icon: Workflow },
  { value: "blueprints",  label: "Blueprints",    icon: Sparkles },
  { value: "routing",     label: "AI Routing",    icon: BarChart3 },
  { value: "catalogue",   label: "Catalogue",     icon: ShoppingBag },
  { value: "test_number", label: "Test Number",   icon: Phone },
];

const DEFAULT_TRIGGER: Trigger = { type: "keyword", keywords: [] };

function ClassicJourneys() {
  const router = useRouter();
  const supabase = createClient();
  const { businessId, loading: businessLoading } = useBusiness();
  const [tab, setTab] = useState<TabValue>("yours");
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0c1f17]" style={{ fontFamily: "var(--font-display)" }}>
            Journeys
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Build conversational flows that run themselves on WhatsApp.
          </p>
        </div>
        <button
          onClick={openNamePrompt}
          disabled={creating}
          className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white transition-all hover:-translate-y-0.5 disabled:opacity-60"
          style={{
            background: "linear-gradient(135deg,#10b981,#059669)",
            boxShadow: "0 6px 16px rgba(16,185,129,.3)",
          }}
        >
          {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          New Journey
        </button>
      </div>

      {/* Usage strip — single combined card, not two donuts */}
      <div className="overflow-hidden rounded-2xl border border-[#d1fae5] bg-gradient-to-br from-white to-emerald-50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-extrabold text-[#0c1f17] text-lg" style={{ fontFamily: "var(--font-display)" }}>
                  {usage.journey_slots_used}
                </span>
                <span className="text-sm text-slate-400">/ {usage.journey_slots_limit}</span>
                <span className="ml-1 text-xs font-semibold text-slate-500">journeys</span>
                {slotsOverLimit && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                    Over limit
                  </span>
                )}
                {slotsNearLimit && <AlertCircle className="size-3.5 text-amber-500" />}
              </div>
              <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(slotsPercent, 100)}%`,
                    background: slotsOverLimit
                      ? "linear-gradient(90deg,#ef4444,#dc2626)"
                      : slotsNearLimit
                        ? "linear-gradient(90deg,#f59e0b,#d97706)"
                        : "linear-gradient(90deg,#10b981,#059669)",
                  }}
                />
              </div>
            </div>
            <div className="hidden sm:block h-10 w-px bg-[#d1fae5]" />
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-extrabold text-[#0c1f17] text-lg" style={{ fontFamily: "var(--font-display)" }}>
                  {usage.ai_credits_used}
                </span>
                <span className="text-sm text-slate-400">/ {usage.ai_credits_limit}</span>
                <span className="ml-1 text-xs font-semibold text-slate-500">AI credits this cycle</span>
                {creditsOverLimit && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                    Over limit
                  </span>
                )}
                {creditsNearLimit && <AlertCircle className="size-3.5 text-amber-500" />}
              </div>
              <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(creditsPercent, 100)}%`,
                    background: creditsOverLimit
                      ? "linear-gradient(90deg,#ef4444,#dc2626)"
                      : creditsNearLimit
                        ? "linear-gradient(90deg,#f59e0b,#d97706)"
                        : "linear-gradient(90deg,#8b5cf6,#6d28d9)",
                  }}
                />
              </div>
            </div>
          </div>
          {(slotsNearLimit || creditsNearLimit || slotsOverLimit || creditsOverLimit) && (
            <Link
              href="/billing"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-100"
            >
              Upgrade plan →
            </Link>
          )}
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#e7ece9] bg-white p-1.5 shadow-sm w-fit">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all ${
                active
                  ? "bg-emerald-500 text-white shadow-sm"
                  : "text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
              }`}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab body */}
      {tab === "yours" && (
        <YourJourneys
          journeys={filtered}
          loading={loading}
          search={search}
          setSearch={setSearch}
          onToggle={toggleStatus}
          onDuplicate={duplicateJourney}
          onDelete={deleteJourney}
          onNew={openNamePrompt}
        />
      )}

      {/* Name-first creation: replaces the old flow of silently inserting
          "Untitled Journey" and letting the user rename it later inside
          the canvas — which is exactly why the list filled up with
          several indistinguishable "Untitled Journey" drafts. */}
      {namePromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !creating && setNamePromptOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e7ece9] bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#0c1f17]" style={{ fontFamily: "var(--font-display)" }}>
              Name your journey
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Pick something you&rsquo;ll recognize in the list later — you can rename it anytime.
            </p>
            <input
              autoFocus
              value={pendingName}
              onChange={(e) => setPendingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && pendingName.trim() && !creating) confirmNamePrompt();
                if (e.key === "Escape") setNamePromptOpen(false);
              }}
              placeholder="e.g. Order confirmation flow"
              maxLength={120}
              className="mt-3 w-full rounded-lg border border-[#e7ece9] px-3 py-2 text-sm text-[#0c1f17] placeholder:text-slate-400 focus-visible:border-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/20"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setNamePromptOpen(false)}
                disabled={creating}
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmNamePrompt}
                disabled={creating || !pendingName.trim()}
                className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                Create
              </button>
            </div>
          </div>
        </div>
      )}
      {tab === "blueprints" && <StubPanel title="Blueprints" subtitle="Pre-built journeys by industry — coming in Phase 4." icon={<Sparkles className="size-7" />} />}
      {tab === "routing" && <AIRoutingPanel journeys={journeys} businessId={businessId} />}
      {tab === "catalogue" && <CataloguePanel />}
      {tab === "test_number" && <StubPanel title="Test Number" subtitle="Send your journey to a test number before going live — coming next." icon={<FlaskConical className="size-7" />} />}
    </div>
  );
}

function YourJourneys({
  journeys, loading, search, setSearch, onToggle, onDuplicate, onDelete, onNew,
}: {
  journeys: Journey[];
  loading: boolean;
  search: string;
  setSearch: (s: string) => void;
  onToggle: (j: Journey) => void;
  onDuplicate: (j: Journey) => void;
  onDelete: (j: Journey) => void;
  onNew: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search journeys..."
          className="w-full rounded-lg border border-[#e7ece9] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0c1f17] placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e7ece9] bg-white shadow-sm">
        <div className="hidden md:grid grid-cols-[1.5fr_100px_1.4fr_1fr_120px_60px] gap-3 border-b border-[#e7ece9] bg-[#f8faf9] px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <div>Name</div>
          <div>Status</div>
          <div>Trigger</div>
          <div>Created by</div>
          <div>Last edited</div>
          <div></div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="size-6 animate-spin text-emerald-500" />
          </div>
        ) : journeys.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500">
              <Workflow className="size-7" />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              {search ? "No journeys match your search" : "No journeys yet"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {search
                ? "Try a different search term."
                : "Create your first journey to start automating WhatsApp conversations."}
            </p>
            {!search && (
              <button
                onClick={onNew}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-600"
              >
                <Plus className="size-4" /> New Journey
              </button>
            )}
          </div>
        ) : (
          <div>
            {journeys.map((j) => (
              <JourneyRow
                key={j.id} journey={j}
                onToggle={onToggle} onDuplicate={onDuplicate} onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function JourneyRow({
  journey, onToggle, onDuplicate, onDelete,
}: {
  journey: Journey;
  onToggle: (j: Journey) => void;
  onDuplicate: (j: Journey) => void;
  onDelete: (j: Journey) => void;
}) {
  const isLive = journey.status === "active";
  const updated = journey.updated_at
    ? formatDistanceToNow(new Date(journey.updated_at), { addSuffix: true })
    : "—";

  return (
    <div className="group grid grid-cols-1 md:grid-cols-[1.5fr_100px_1.4fr_1fr_120px_60px] gap-3 items-center border-b border-[#e7ece9] px-5 py-3.5 hover:bg-[#f8faf9] transition-colors last:border-b-0">
      <Link href={`/journeys/${journey.id}/canvas`} className="min-w-0">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-700 shrink-0">
            <Workflow className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[#0c1f17]">{journey.name}</div>
            <div className="md:hidden text-[11px] text-slate-400 mt-0.5">
              {triggerSummary(journey.trigger)}
            </div>
          </div>
        </div>
      </Link>

      <div>
        <button
          onClick={(e) => { e.preventDefault(); onToggle(journey); }}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-all ${
            isLive
              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
          }`}
        >
          {isLive ? <Power className="size-3" /> : <PowerOff className="size-3" />}
          {isLive ? "Live" : "Draft"}
        </button>
      </div>

      <div className="hidden md:block min-w-0">
        <div className="truncate text-xs text-slate-600 font-medium">
          {triggerSummary(journey.trigger)}
        </div>
      </div>

      <div className="hidden md:block text-xs text-slate-500 truncate">
        {journey.created_by || "You"}
      </div>

      <div className="hidden md:block text-xs text-slate-400">{updated}</div>

      <div onClick={(e) => e.stopPropagation()} className="justify-self-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors" />
            }
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="bg-white border-[#e7ece9]">
            <DropdownMenuItem
              render={<Link href={`/journeys/${journey.id}/canvas`} />}
              className="text-slate-700 focus:bg-slate-100"
            >
              <Edit2 className="size-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDuplicate(journey)} className="text-slate-700 focus:bg-slate-100">
              <Copy className="size-4" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-[#e7ece9]" />
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(journey)}>
              <Trash2 className="size-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

const LAUNCH_CARDS: {
  icon: typeof Send;
  title: string;
  subtitle: string;
  badge?: string;
  href?: string;
  soon?: boolean;
}[] = [
  {
    icon: Send,
    title: "Launch Broadcast Campaign",
    subtitle: "Reach your WhatsApp audience with offers, updates and alerts.",
    href: "/broadcasts/new",
  },
  {
    icon: Smartphone,
    title: "Launch WhatsApp Status Ad",
    subtitle: "Publish scroll-stopping offers directly to WhatsApp Status.",
    badge: "SOON",
    soon: true,
  },
  {
    icon: UserPlus,
    title: "Launch Lead Form Ads",
    subtitle: "Capture high-intent leads and follow up instantly on WhatsApp.",
    badge: "SOON",
    soon: true,
  },
  {
    icon: Bot,
    title: "Create AI Agent",
    subtitle: "Qualify leads, answer questions and close sales automatically.",
    badge: "AI",
    href: "/agents",
  },
];

function CataloguePanel() {
  const router = useRouter();

  return (
    <div className="space-y-5">
      {/* Launch cards */}
      <div>
        <h2 className="mb-3 text-sm font-bold text-[#0c1f17]">What would you like to launch?</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LAUNCH_CARDS.map((card) => (
            <button
              key={card.title}
              onClick={() => {
                if (card.soon) { toast("Coming soon"); return; }
                if (card.href) router.push(card.href);
              }}
              className={`group flex items-start gap-3 rounded-2xl border border-[#e7ece9] bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md ${card.soon ? "opacity-80" : ""}`}
            >
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-700">
                <card.icon className="size-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#0c1f17]">{card.title}</span>
                  {card.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                        card.badge === "AI"
                          ? "bg-purple-100 text-purple-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {card.badge}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{card.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Product catalog — managed in Meta's own tools, not re-built here.
          Connecting a catalog involves Business Manager permissions and a
          WABA-level link that only Meta's own flow can guarantee stays
          correct as their API changes. Pointing to it directly avoids
          shipping a from-scratch OAuth integration nobody here can test
          against a real catalog before it reaches a live account. */}
      <div className="overflow-hidden rounded-2xl border border-[#e7ece9] bg-white shadow-sm">
        <div className="flex items-start gap-3 border-b border-[#e7ece9] px-5 py-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <ShoppingBag className="size-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0c1f17]">Product catalog</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Catalogs are created and connected to your WhatsApp number in Meta&apos;s own
              Commerce Manager — that keeps your product data and permissions exactly where
              Meta expects them, and it&apos;s the same place Meta will send you to fix anything
              that goes wrong with a catalog.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 px-5 py-4">
          <a
            href="https://business.facebook.com/commerce_manager"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600"
          >
            <PlugZap className="size-3.5" /> Open Commerce Manager
          </a>
          <a
            href="https://www.facebook.com/business/help/158662536425974"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7ece9] bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
          >
            How to connect a catalog to WhatsApp (Meta&apos;s guide)
          </a>
        </div>

        <div className="border-t border-[#e7ece9] bg-[#f8faf9] px-5 py-3">
          <p className="text-[11px] text-slate-500">
            Once connected, copy the catalog&apos;s ID from Commerce Manager (Settings → Catalog ID)
            and paste it into a Catalogue / Single Product / Multi Product step on the Canvas
            when you build that part of a flow.
          </p>
        </div>
      </div>
    </div>
  );
}

function AIRoutingPanel({
  journeys, businessId,
}: {
  journeys: Journey[];
  businessId: string | null;
}) {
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

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[#e7ece9] bg-white shadow-sm">
        <div className="flex items-start justify-between gap-4 p-5">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <BarChart3 className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0c1f17]">AI Routing</h2>
              <p className="mt-1 max-w-xl text-xs text-slate-500">
                When a message doesn&apos;t match any journey&apos;s exact keyword, let AI read it
                and send it to whichever active journey best fits — instead of going straight
                to your assigned Agent. Off by default, since it spends one AI call on every
                unmatched message.
              </p>
            </div>
          </div>
          <button
            onClick={toggle}
            disabled={loading || saving || !businessId}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled ? "bg-emerald-500" : "bg-slate-200"}`}
            aria-pressed={enabled}
            aria-label="Toggle AI Routing"
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform ${enabled ? "translate-x-5" : "translate-x-0.5"}`}
            />
          </button>
        </div>

        <div className="border-t border-[#e7ece9] bg-[#f8faf9] px-5 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Journeys AI Routing can choose between ({candidates.length})
          </p>
          {candidates.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">
              No named, active journeys yet — give a journey a real name and an active status
              for it to show up here.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {candidates.map((j) => (
                <span
                  key={j.id}
                  className="rounded-full border border-[#e7ece9] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                >
                  {j.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StubPanel({ title, subtitle, icon }: { title: string; subtitle: string; icon: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e7ece9] bg-white py-16 px-6 text-center shadow-sm">
      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500">
        {icon}
      </div>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-400 max-w-sm">{subtitle}</p>
    </div>
  );
}

export default function JourneysPage() {
  return process.env.NEXT_PUBLIC_JOURNEYS_V3 === "off" ? <ClassicJourneys /> : <JourneysV3 />;
}
