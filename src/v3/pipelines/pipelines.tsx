"use client";

// src/v3/pipelines/pipelines.tsx — Pipelines page, v3 look (design/perfchat-ui-v3/pipelines.html).
// All loading / seeding / moving / creating logic below is copied unchanged from the old
// src/app/(dashboard)/pipelines/page.tsx. The board, deal card and summary tiles are new
// (light theme). The deal form and the pipeline settings sheet are the existing components.

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Pipeline, PipelineStage, Deal } from "@/types";
import { PipelineSettings } from "@/components/pipelines/pipeline-settings";
import { DealForm } from "@/components/pipelines/deal-form";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GitBranch, Plus, ChevronDown, Settings } from "lucide-react";
import { toast } from "sonner";
import { useBusiness } from "@/hooks/use-business";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./pipelines.css";
import { PipelineBoardV3 } from "./pipeline-board";
import { formatMoney } from "./deal-card";

// Spec-defined seed — name and color per the product spec.
const SPEC_DEFAULT_STAGES = [
  { name: "New Lead", color: "#3b82f6", position: 0 }, // blue
  { name: "Qualified", color: "#eab308", position: 1 }, // yellow
  { name: "Proposal Sent", color: "#f97316", position: 2 }, // orange
  { name: "Negotiation", color: "#8b5cf6", position: 3 }, // purple
  { name: "Won", color: "#22c55e", position: 4 }, // green
];

export function PipelinesV3() {
  const supabase = createClient();

  const { businessId } = useBusiness();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>("");
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialog / sheet state
  const [newPipelineOpen, setNewPipelineOpen] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState("");
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Deal form state is lifted here so both the top-bar "Add Deal" and
  // the per-column "+" trigger the same Sheet.
  const [dealFormOpen, setDealFormOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);
  const [defaultStageId, setDefaultStageId] = useState<string>("");

  // Guard against double-seeding (React StrictMode double-effect in dev).
  const seedAttempted = useRef(false);

  const loadPipelines = useCallback(async () => {
    const { data, error } = await supabase
      .from("pipelines")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at");
    if (error) {
      console.error("Failed to load pipelines:", error.message);
      return [];
    }
    return data ?? [];
  }, [supabase, businessId]);

  const loadStages = useCallback(
    async (pipelineId: string) => {
      const { data } = await supabase
        .from("pipeline_stages")
        .select("*")
        .eq("pipeline_id", pipelineId)
        .order("position");
      return data ?? [];
    },
    [supabase],
  );

  const loadDeals = useCallback(
    async (pipelineId: string) => {
      const { data } = await supabase
        .from("deals")
        .select("*, contact:contacts(*), assignee:profiles!deals_assigned_to_fkey(*)")
        .eq("pipeline_id", pipelineId)
        .order("created_at", { ascending: false });
      return (data ?? []) as Deal[];
    },
    [supabase],
  );

  const seedDefaultPipeline = useCallback(async (): Promise<Pipeline | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return null;

    const { data: pipeline, error } = await supabase
      .from("pipelines")
      .insert({ user_id: user.id, business_id: businessId, name: "Sales Pipeline" })
      .select()
      .single();

    if (error || !pipeline) {
      console.error("Failed to seed pipeline:", error?.message);
      return null;
    }

    const stagesPayload = SPEC_DEFAULT_STAGES.map((s) => ({
      pipeline_id: pipeline.id,
      name: s.name,
      color: s.color,
      position: s.position,
    }));
    await supabase.from("pipeline_stages").insert(stagesPayload);

    return pipeline as Pipeline;
  }, [supabase, businessId]);

  // Initial load + seed-if-empty
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let list = await loadPipelines();

      if (list.length === 0 && !seedAttempted.current) {
        seedAttempted.current = true;
        const seeded = await seedDefaultPipeline();
        if (seeded) list = await loadPipelines();
      }

      if (cancelled) return;
      setPipelines(list);
      if (list.length > 0) {
        setSelectedPipelineId((prev) =>
          prev && list.some((p) => p.id === prev) ? prev : list[0].id,
        );
      } else {
        setSelectedPipelineId("");
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadPipelines, seedDefaultPipeline]);

  // Load stages + deals whenever selected pipeline changes.
  // Clearing on no-selection is a legitimate sync with URL/prop
  // state; the load completion uses async setters inside promise
  // callbacks (not synchronous in the effect body).
  useEffect(() => {
    if (!selectedPipelineId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStages([]);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDeals([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const [s, d] = await Promise.all([
        loadStages(selectedPipelineId),
        loadDeals(selectedPipelineId),
      ]);
      if (cancelled) return;
      setStages(s);
      setDeals(d);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedPipelineId, loadStages, loadDeals]);

  const refreshPipelines = useCallback(async () => {
    const list = await loadPipelines();
    setPipelines(list);
    if (list.length === 0) setSelectedPipelineId("");
    else if (!list.some((p) => p.id === selectedPipelineId))
      setSelectedPipelineId(list[0].id);
  }, [loadPipelines, selectedPipelineId]);

  const refreshStages = useCallback(async () => {
    if (!selectedPipelineId) return;
    setStages(await loadStages(selectedPipelineId));
  }, [loadStages, selectedPipelineId]);

  const refreshDeals = useCallback(async () => {
    if (!selectedPipelineId) return;
    setDeals(await loadDeals(selectedPipelineId));
  }, [loadDeals, selectedPipelineId]);

  const handleDealMoved = useCallback(
    async (dealId: string, newStageId: string) => {
      // Optimistic update — board already animated; just persist.
      setDeals((prev) =>
        prev.map((d) => (d.id === dealId ? { ...d, stage_id: newStageId } : d)),
      );
      const { error } = await supabase
        .from("deals")
        .update({ stage_id: newStageId })
        .eq("id", dealId);
      if (error) {
        toast.error("Failed to move deal");
        refreshDeals();
      }
    },
    [supabase, refreshDeals],
  );

  const handleAddDeal = useCallback(
    (stageId?: string) => {
      setEditingDeal(null);
      setDefaultStageId(stageId ?? stages[0]?.id ?? "");
      setDealFormOpen(true);
    },
    [stages],
  );

  const handleEditDeal = useCallback((deal: Deal) => {
    setEditingDeal(deal);
    setDefaultStageId(deal.stage_id);
    setDealFormOpen(true);
  }, []);

  async function handleCreatePipeline() {
    const name = newPipelineName.trim();
    if (!name) return;
    setCreating(true);

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
      setCreating(false);
      return;
    }

    const { data: pipeline, error } = await supabase
      .from("pipelines")
      .insert({ user_id: user.id, business_id: businessId, name })
      .select()
      .single();

    if (error || !pipeline) {
      toast.error("Failed to create pipeline");
      setCreating(false);
      return;
    }

    const stagesPayload = SPEC_DEFAULT_STAGES.map((s) => ({
      pipeline_id: pipeline.id,
      name: s.name,
      color: s.color,
      position: s.position,
    }));
    await supabase.from("pipeline_stages").insert(stagesPayload);

    setNewPipelineName("");
    setNewPipelineOpen(false);
    setSelectedPipelineId(pipeline.id);
    await refreshPipelines();
    setCreating(false);
    toast.success("Pipeline created");
  }

  const selectedPipeline = pipelines.find((p) => p.id === selectedPipelineId);

  // ── summary numbers (same rules as the old analytics strip) ──
  const sortedStages = useMemo(() => [...stages].sort((a, b) => a.position - b.position), [stages]);
  const currency = useMemo(() => {
    const c = new Map<string, number>();
    for (const d of deals) c.set(d.currency || "USD", (c.get(d.currency || "USD") ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";
  }, [deals]);
  const stats = useMemo(() => {
    const active = deals.filter((d) => d.status !== "lost");
    const open = active.filter((d) => d.status !== "won");
    const sum = (arr: Deal[]) => arr.reduce((s, d) => s + Number(d.value || 0), 0);
    // chance of winning by stage: first ≈10%, rising to 90% before the last stage, last = 100%
    const prob = (stageId: string) => {
      const n = sortedStages.length;
      const i = sortedStages.findIndex((s) => s.id === stageId);
      if (n <= 1) return 1;
      if (i < 0) return 0;
      if (i === n - 1) return 1;
      const slots = n - 1;
      return slots <= 1 ? 0.1 : 0.1 + (i / (slots - 1)) * 0.8;
    };
    const weighted = open.reduce((s, d) => s + Number(d.value || 0) * prob(d.stage_id), 0);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const inMonth = (d: Deal) => { const ts = d.updated_at ?? d.created_at; return ts ? new Date(ts) >= monthStart : false; };
    const won = deals.filter((d) => d.status === "won" && inMonth(d));
    const lost = deals.filter((d) => d.status === "lost" && inMonth(d));
    return {
      openCount: open.length, openValue: sum(open), weighted,
      wonCount: won.length, wonValue: sum(won), lostCount: lost.length,
      avg: active.length ? sum(active) / active.length : 0,
    };
  }, [deals, sortedStages]);

  if (loading) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
        <div className="h-8 w-48 animate-pulse rounded-lg" style={{ background: "var(--soft)" }} />
        <div className="mt-6 flex gap-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-96 flex-1 animate-pulse rounded-2xl" style={{ background: "var(--soft)" }} />)}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Pipelines"
        subtitle="Drag a deal to the next stage as the chat moves forward."
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger className="v3-select" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <GitBranch size={15} aria-hidden />
                <span>{selectedPipeline?.name ?? "Select pipeline"}</span>
                <ChevronDown size={14} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                {pipelines.length === 0 && <DropdownMenuItem disabled>No pipelines yet</DropdownMenuItem>}
                {pipelines.map((p) => (
                  <DropdownMenuItem key={p.id} onClick={() => setSelectedPipelineId(p.id)}>
                    <GitBranch className="mr-2 h-3.5 w-3.5" />{p.name}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                {selectedPipeline && (
                  <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                    <Settings className="mr-2 h-3.5 w-3.5" /> Manage pipelines
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" onClick={() => setNewPipelineOpen(true)}><Plus size={14} /> Add pipeline</Button>
            <Button onClick={() => handleAddDeal()} disabled={!selectedPipelineId || stages.length === 0}><Plus size={14} /> New deal</Button>
          </>
        }
      />

      {pipelines.length === 0 ? (
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", fontSize: 16, marginBottom: 4 }}>No pipelines yet</b>
          Create a pipeline to start tracking deals.
          <div style={{ marginTop: 12 }}><Button onClick={() => setNewPipelineOpen(true)}><Plus size={14} /> Create pipeline</Button></div>
        </div>
      ) : (
        <>
          <div className="v3-tiles">
            <div className="v3-t blue" title="Deals that are not Won or Lost"><div className="k">Open deals</div><div className="v">{stats.openCount}</div><div className="s">{formatMoney(stats.openValue, currency)} in play</div></div>
            <div className="v3-t violet" title="Each open deal's value × the chance of winning at its stage"><div className="k">Weighted forecast</div><div className="v">{formatMoney(stats.weighted, currency)}</div><div className="s">chance-adjusted</div></div>
            <div className="v3-t green"><div className="k">Won this month</div><div className="v">{stats.wonCount}</div><div className="s">{formatMoney(stats.wonValue, currency)}{stats.lostCount > 0 ? ` · ${stats.lostCount} lost` : ""}</div></div>
            <div className="v3-t amber" title="Pipeline value divided by deals that are not Lost"><div className="k">Avg deal size</div><div className="v">{formatMoney(stats.avg, currency)}</div><div className="s">across all stages</div></div>
          </div>
          <PipelineBoardV3
            stages={stages} deals={deals} currency={currency}
            onDealMoved={handleDealMoved} onAddDeal={handleAddDeal} onEditDeal={handleEditDeal}
          />
        </>
      )}

      {/* New pipeline dialog (unchanged) */}
      <Dialog open={newPipelineOpen} onOpenChange={setNewPipelineOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>New pipeline</DialogTitle></DialogHeader>
          <div className="py-2">
            <Label>Pipeline name</Label>
            <Input
              value={newPipelineName}
              onChange={(e) => setNewPipelineName(e.target.value)}
              placeholder="e.g., Enterprise Sales"
              className="mt-2"
              onKeyDown={(e) => { if (e.key === "Enter") handleCreatePipeline(); }}
            />
            <p className="mt-2 text-xs" style={{ color: "var(--ink-3)" }}>Default stages (New Lead → Won) will be created automatically.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewPipelineOpen(false)}>Cancel</Button>
            <Button onClick={handleCreatePipeline} disabled={creating || !newPipelineName.trim()}>
              {creating ? "Creating..." : "Create pipeline"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selectedPipeline && (
        <PipelineSettings
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          pipeline={selectedPipeline}
          stages={stages}
          onPipelinesChanged={refreshPipelines}
          onStagesChanged={refreshStages}
          onCreateNewPipeline={() => { setSettingsOpen(false); setNewPipelineOpen(true); }}
        />
      )}

      <DealForm
        open={dealFormOpen}
        onOpenChange={setDealFormOpen}
        deal={editingDeal}
        pipelineId={selectedPipelineId}
        stages={stages}
        defaultStageId={defaultStageId}
        onSaved={refreshDeals}
      />
    </div>
  );
}
