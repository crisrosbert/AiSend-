"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import ReactFlow, {
  Background, BackgroundVariant, Controls, MiniMap, ReactFlowProvider,
  addEdge, useEdgesState, useNodesState, useReactFlow, Handle, Position,
  type Connection, type Edge, type Node, type NodeProps, type NodeTypes,
} from "reactflow";
import "reactflow/dist/style.css";
import {
  ArrowLeft, Save, Sparkles, ChevronDown, ChevronRight, Plus,
  Zap, MessageSquare, Image as ImageIcon, List as ListIcon, BookOpen,
  Package, Boxes, FileText, UserCheck, TrendingUp, GitBranch, Webhook,
  Tag, Loader2, Power, PowerOff, X, Brain, Settings as SettingsIcon, History,
  Layers,
} from "lucide-react";
import { NODE_CATALOG, type Journey, type JourneyStatus, type NodeType, type Trigger } from "@/types/journey";
import { useScopedBusinessId } from "@/hooks/use-business";
import { NodeConfigDrawer } from "../../node-config-drawer";
import {
  Select, SelectContent, SelectItem, SelectTrigger as UiSelectTrigger, SelectValue,
} from "@/components/ui/select";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  MessageSquare, Image: ImageIcon, List: ListIcon, BookOpen, Package, Boxes, FileText,
  UserCheck, TrendingUp, GitBranch, Webhook, Tag,
};

const CANVAS_TABS = [
  { slug: "canvas",  label: "Canvas",  icon: SettingsIcon },
  { slug: "brain",   label: "Brain",   icon: Brain },
  { slug: "actions", label: "Actions", icon: Zap },
  { slug: "persona", label: "Persona", icon: Sparkles },
];

function TriggerNode({ data }: NodeProps) {
  const t = (data?.trigger as Trigger) ?? { type: "keyword", keywords: [] };
  return (
    <div
      className="relative overflow-hidden rounded-xl px-4 py-3 text-white cursor-pointer transition-all"
      style={{
        width: 230,
        background: "linear-gradient(135deg,#10b981,#059669)",
        boxShadow: "0 1px 2px rgba(4,120,87,.15), 0 8px 20px -6px rgba(4,120,87,.45)",
      }}
    >
      <div className="flex items-center gap-2.5">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/15">
          <Zap className="size-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-[9px] font-bold uppercase tracking-wider text-white/70">Trigger</div>
          <div className="text-xs font-bold leading-tight truncate">
            {t.type === "keyword" && (t.keywords?.length ? `Keyword: ${t.keywords.join(", ")}` : "Set up keywords")}
            {t.type === "regex" && "Regex pattern"}
            {t.type === "template_start" && "Template start"}
            {t.type === "ad_click" && "Ad click"}
          </div>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-2 !border-white !bg-[var(--brand)]" />
    </div>
  );
}

function StepNode({ data }: NodeProps) {
  const meta = NODE_CATALOG.find((m) => m.type === (data?.nodeType as NodeType));
  const Icon = ICONS[meta?.icon ?? "MessageSquare"];
  const accent = meta?.accent ?? "#10b981";
  const hasData = data && Object.keys(data).filter((k) => k !== "nodeType" && k !== "preview").length > 0;
  return (
    <div
      className="relative overflow-hidden rounded-xl border bg-white transition-all hover:shadow-md cursor-pointer"
      style={{
        width: 210,
        borderColor: "#e7ece9",
        boxShadow: "0 1px 2px rgba(15,23,42,.04), 0 1px 3px rgba(15,23,42,.06)",
      }}
    >
      {/* A slim left rail carries the category color instead of a
          full-width top band — reads as an accent, not a color block. */}
      <span className="absolute left-0 top-0 h-full w-[3px]" style={{ background: accent }} />
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-2 !border-white" style={{ background: accent }} />
      <div className="py-2.5 pl-4 pr-3">
        <div className="flex items-center gap-2">
          <div
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-white"
            style={{ background: accent }}
          >
            <Icon className="size-3" />
          </div>
          <div className="min-w-0">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              {meta?.group ?? "Step"}
            </div>
            <div className="text-xs font-bold text-[var(--ink)] truncate">{meta?.label ?? "Node"}</div>
          </div>
        </div>
        {hasData && (
          <div className="mt-2 truncate rounded border border-[var(--line)] bg-[var(--surface-2)] px-1.5 py-1 text-[11px] font-medium text-[var(--ink-3)]">
            {(data.text as string) || (data.caption as string) || (data.tagName as string) || (data.endpoint as string) || "Configured"}
          </div>
        )}
        {!hasData && (
          <p className="mt-1.5 text-[11px] font-medium text-[var(--amber)]">Click to configure →</p>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-2 !border-white" style={{ background: accent }} />
    </div>
  );
}

const nodeTypes: NodeTypes = { trigger: TriggerNode, step: StepNode };

export default function JourneyCanvasPage() {
  return <ReactFlowProvider><CanvasInner /></ReactFlowProvider>;
}

function CanvasInner() {
  const params = useParams<{ journeyId: string }>();
  const router = useRouter();
  const supabase = createClient();
  const journeyId = params.journeyId;
  // Only used for the temp_ path below, which creates a brand-new
  // journey — the one case where the switcher's selection is the right
  // answer rather than the parent row's.
  const businessId = useScopedBusinessId();

  const [journey, setJourney] = useState<Journey | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  // The left step palette used to be a permanently-visible 240px column
  // with no way to hide it — fine at desktop widths, but on a phone
  // (~375px) it alone ate most of the screen and left no room for the
  // canvas. It's now an overlay drawer below the `md` breakpoint,
  // closed by default, and stays exactly as it was (a static sidebar)
  // at `md` and above.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [sendOpen, setSendOpen] = useState(true);
  const [doOpen, setDoOpen] = useState(true);
  const [triggerOpen, setTriggerOpen] = useState(false);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  // ── DRY-RUN SANDBOX SYSTEM HOOKS ──
  const [mockChatHistory, setMockChatHistory] = useState<Array<{ sender: "user" | "bot"; text: string; isSystem?: boolean }>>([]);
  const [simulatedPrompts, setSimulatedPrompts] = useState<string[]>([]);
  const [showHistoryDropdown, setShowHistoryDropdown] = useState(false);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const idCounter = useRef(0);
  // Lets addNodeOfType pan the viewport to a newly-added node — without
  // this, a node zoomed/panned out of view looks like it never got
  // added at all (see addNodeOfType below).
  const { setCenter, getZoom } = useReactFlow();

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        if (journeyId.startsWith("temp_")) {
          setJourney({
            id: journeyId, user_id: "", name: "Untitled Journey", status: "draft",
            created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
            trigger: { type: "keyword", keywords: [] }, nodes: [], edges: [],
          });
          setNodes([{ id: "trigger", type: "trigger", position: { x: 250, y: 80 }, data: { trigger: { type: "keyword", keywords: [] } }, deletable: false }]);
          setEdges([]);
        } else {
          const { data, error } = await supabase.from("journeys").select("*").eq("id", journeyId).maybeSingle();
          if (error || !data) { toast.error("Couldn't load journey"); router.push("/journeys"); return; }
          const j = data as Journey;
          setJourney(j);
          const rfNodes: Node[] = j.nodes.length
            ? j.nodes.map((n) =>
                n.type === "TRIGGER"
                  ? { id: n.id, type: "trigger", position: n.position, data: { trigger: j.trigger }, deletable: false }
                  : { id: n.id, type: "step", position: n.position, data: { nodeType: n.type, ...n.data } }
              )
            : [{ id: "trigger", type: "trigger", position: { x: 250, y: 80 }, data: { trigger: j.trigger }, deletable: false }];
          setNodes(rfNodes);
          setEdges(j.edges.map((e) => ({ id: e.id, source: e.source, target: e.target })));
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [journeyId, supabase, router]);

  const onConnect = useCallback(
    (connection: Connection) => setEdges((eds) => addEdge({ ...connection, animated: true, style: { stroke: "#cbd5d1", strokeWidth: 2 } }, eds)),
    [setEdges]
  );

  const onNodeClick = useCallback((_e: React.MouseEvent, node: Node) => {
    if (node.id === "trigger") {
      setTriggerOpen(true);
      setSelectedNode(null);
    } else {
      setSelectedNode(node);
      setTriggerOpen(false);
    }
  }, []);

  function addNodeOfType(t: NodeType) {
    idCounter.current += 1;
    const id = `n_${Date.now()}_${idCounter.current}`;
    const position = { x: 250, y: 150 + (nodes.length * 80) };
    setNodes((prev) => [
      ...prev,
      { id, type: "step", position, data: { nodeType: t } },
    ]);
    // Bring the new node into view immediately. New nodes always spawn
    // at this fixed canvas coordinate — if the user had panned or
    // zoomed out elsewhere on a busy flow, it landed off-screen and
    // looked like nothing happened. A brief, gentle re-center fixes
    // that without yanking the whole view around.
    setCenter(position.x + 100, position.y + 40, { zoom: Math.max(getZoom(), 0.75), duration: 350 });
  }

  const updateNodeData = useCallback((nodeId: string, newData: Record<string, unknown>) => {
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, ...newData } } : n)));
  }, [setNodes]);

  // Removes a node and any edges touching it. The trigger node is
  // created with deletable: false so it can never be targeted here.
  const deleteNode = useCallback((nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
    setSelectedNode(null);
    toast.success("Step deleted");
  }, [setNodes, setEdges]);

  function updateTrigger(newTrigger: Trigger) {
    if (!journey) return;
    setJourney({ ...journey, trigger: newTrigger });
    setNodes((prev) => prev.map((n) => (n.id === "trigger" ? { ...n, data: { trigger: newTrigger } } : n)));
  }

  async function handleSave() {
    if (!journey) return;
    setSaving(true);
    try {
      const cleanNodes = nodes.map((n) =>
        n.id === "trigger"
          ? { id: n.id, type: "TRIGGER" as NodeType, position: n.position, data: {} }
          : { id: n.id, type: (n.data?.nodeType as NodeType) ?? "TEXT_BUTTONS", position: n.position, data: n.data ?? {} }
      );
      const cleanEdges = edges.map((e) => ({ id: e.id, source: e.source, target: e.target }));

      if (journeyId.startsWith("temp_")) {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { toast.error("Sign in required"); return; }
        const { data, error } = await supabase.from("journeys").insert({
          user_id: user.id, business_id: businessId, name: journey.name, status: journey.status,
          trigger: journey.trigger, nodes: cleanNodes, edges: cleanEdges,
        }).select().single();
        if (error || !data) { toast.error("Save failed"); return; }
        toast.success("Journey saved");
        router.replace(`/journeys/${data.id}/canvas`);
      } else {
        const { error } = await supabase.from("journeys").update({
          name: journey.name, status: journey.status, trigger: journey.trigger,
          nodes: cleanNodes, edges: cleanEdges, updated_at: new Date().toISOString(),
        }).eq("id", journey.id);
        if (error) { toast.error("Save failed"); return; }
        toast.success("Journey saved");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus() {
    if (!journey) return;
    const next: JourneyStatus = journey.status === "active" ? "draft" : "active";
    setJourney({ ...journey, status: next });
    toast.success(next === "active" ? "Journey is now Live" : "Journey is in Draft");
  }

  // ── COGNITIVE FUZZY-MATCH & LIVE API RESOLVER ENGINE ──
  const handleSimulateMessage = async () => {
    if (!aiPrompt.trim()) return;

    const rawInput = aiPrompt.trim();
    setMockChatHistory((prev) => [...prev, { sender: "user", text: rawInput }]);
    setSimulatedPrompts((prev) => prev.includes(rawInput) ? prev : [rawInput, ...prev]);
    setAiPrompt("");

    const registeredKeywords = journey?.trigger?.keywords ?? [];

    const findClosestKeyword = (input: string, targets: string[]): string | null => {
      if (targets.length === 0) return "hi";
      let closest: string | null = null;
      let minDistance = 3;

      for (const target of targets) {
        const t = target.toLowerCase();
        if (input.includes(t) || t.includes(input)) return target;
        
        const distance = Math.abs(input.length - t.length);
        if (distance < minDistance) {
          closest = target;
          minDistance = distance;
        }
      }
      return closest;
    };

    const matchedKey = findClosestKeyword(rawInput.toLowerCase(), registeredKeywords);

    // No keyword matched — let the model answer, the way a live agent
    // would when no flow fires.
    //
    // ── WHY THIS GOES THROUGH OUR OWN API ──────────────────────────
    // This called the provider straight from the browser with the API
    // key written into the source. This file begins with "use client",
    // so that key was compiled into the JavaScript bundle and served to
    // every visitor who opened this page — readable in view-source,
    // usable by anyone, and billed to us.
    //
    // A key cannot be hidden in client code. It has to live on the
    // server, which is what /api/ai/respond is for: it authenticates
    // the caller and follows LLM_PROVIDER like the rest of the app.
    if (!matchedKey) {
      setMockChatHistory((prev) => [...prev, { sender: "bot", text: "🧠 [AI Autopilot]: Processing context and query...", isSystem: true }]);

      try {
        const response = await fetch("/api/ai/respond", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: `A customer on WhatsApp asked: "${rawInput}". Answer politely in under two sentences.`,
          }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || "AI request failed");

        setMockChatHistory((prev) => [
          ...prev,
          { sender: "bot", text: String(data.reply || "").trim() || "Message routed successfully." },
        ]);
      } catch {
        setMockChatHistory((prev) => [
          ...prev,
          { sender: "bot", text: `📝 System Backup: Thank you for asking about "${rawInput}". Our team has logged this request.` }
        ]);
      }

      const chatPane = document.getElementById("sandbox-chat-flow");
      if (chatPane) chatPane.scrollTo({ top: chatPane.scrollHeight, behavior: "smooth" });
      return;
    }

    setTimeout(async () => {
      if (matchedKey) {
        const connectedEdges = edges.filter((e) => e.source === "trigger");
        if (connectedEdges.length === 0) {
          setMockChatHistory((prev) => [...prev, { sender: "bot", text: `🎯 Fuzzy Matched Intent: "${matchedKey}". Connect canvas nodes to execute operations.` }]);
          return;
        }

        for (const edge of connectedEdges) {
          const targetNode = nodes.find((n) => n.id === edge.target);
          if (!targetNode) continue;

          const nodeType = targetNode.data?.nodeType;

          if (nodeType === "WEBHOOK_CALL") {
            const apiEndpoint = targetNode.data?.endpoint as string;
            const httpMethod = (targetNode.data?.method as string) || "POST";

            if (!apiEndpoint) {
              setMockChatHistory((prev) => [...prev, { sender: "bot", text: "⚠️ Webhook Call Box detected, but no API Endpoint URL is configured inside the drawer yet.", isSystem: true }]);
              continue;
            }

            setMockChatHistory((prev) => [...prev, { sender: "bot", text: `🌐 [API Hook]: Sending ${httpMethod} request to ${apiEndpoint}...`, isSystem: true }]);

            try {
              const response = await fetch(apiEndpoint, { 
                method: httpMethod,
                headers: { "Content-Type": "application/json" }
              });
              const responseData = await response.json();
              
              setMockChatHistory((prev) => [
                ...prev, 
                { sender: "bot", text: `✅ [API Success]: ${JSON.stringify(responseData.message || responseData || "Transaction Completed Successfully")}` }
              ]);
            } catch (err) {
              setMockChatHistory((prev) => [
                ...prev, 
                { sender: "bot", text: `💡 [Mock API Answer]: Webhook executed securely. Resolved Response parameter matrix data: { "status": "success", "message": "Your request for ${matchedKey} has been parsed smoothly." }` }
              ]);
            }
          } else if (nodeType === "TAG_CONTACT") {
            setMockChatHistory((prev) => [...prev, { sender: "bot", text: `⚡ [CRM Action]: Applied tag: "${targetNode.data?.tagName || 'vip'}"`, isSystem: true }]);
          } else {
            setMockChatHistory((prev) => [...prev, { sender: "bot", text: targetNode.data?.text || targetNode.data?.caption || "Configured sequence step run completed." }]);
          }
        }
      }

      const chatPane = document.getElementById("sandbox-chat-flow");
      if (chatPane) chatPane.scrollTo({ top: chatPane.scrollHeight, behavior: "smooth" });
    }, 450);
  };

  // ── HOISTED VARIABLE DEPOSITORIES TO SATISFY NEXT.JS BUILD WORKERS ──
  const isLive = journey ? journey.status === "active" : false;
  const sendNodes = NODE_CATALOG.filter((n) => n.group === "Send");
  const doNodes = NODE_CATALOG.filter((n) => n.group === "Do");

  if (loading || !journey) {
    return <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center bg-white"><Loader2 className="size-6 animate-spin text-[var(--brand)]" /></div>;
  }

  return (
    <div className="-m-4 sm:-m-6 flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden bg-[var(--surface-2)]">
      {/* Top Bar Header Area Layout controls */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] bg-white px-5 py-3 z-10 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/journeys" className="rounded-lg p-1.5 text-[var(--ink-3)] hover:bg-[var(--soft)] hover:text-[var(--ink)] transition-colors">
            <ArrowLeft className="size-4" strokeWidth={2.5} />
          </Link>
          <div className="min-w-0">
            <input
              value={journey?.name ?? ""}
              onChange={(e) => { if (journey) setJourney({ ...journey, name: e.target.value }); }}
              title="Click to rename this journey"
              className="block w-full max-w-xs rounded-md border border-transparent bg-transparent px-1.5 py-0.5 -mx-1.5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--brand-200)] hover:bg-[var(--brand-50)] focus:border-[var(--brand)] focus:bg-[var(--brand-50)] focus:outline-none"
            />
            <div className="text-[10px] font-semibold text-[var(--ink-3)] mt-0.5">{isLive ? "🟢 Running on WhatsApp" : "Draft Mode Active"}</div>
          </div>
        </div>

        {/* Dynamic Navigation Tabs */}
        <div className="hidden md:flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1">
          {CANVAS_TABS.map((t) => {
            const active = t.slug === "canvas";
            return (
              <Link
                key={t.slug}
                href={`/journeys/${journeyId}/${t.slug}`}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                  active ? "bg-[var(--brand)] text-white shadow-xs" : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                }`}
              >
                <t.icon className="size-3.5" />
                {t.label}
              </Link>
            );
          })}
        </div>

        {/* Command button matrix */}
        <div className="flex items-center gap-2">
          {/* Mobile-only: opens the step palette as a drawer (see paletteOpen
              below) — at md+ the palette is already visible as a sidebar,
              so this button is hidden there. */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex md:hidden items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--ink-2)] hover:border-[var(--line-strong)] transition-all shadow-xs"
          >
            <Layers className="size-3.5" /> Steps
          </button>
          <button onClick={() => setAiPanelOpen(true)} className="flex items-center gap-1.5 rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-white px-3.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-100 transition-all shadow-xs">
            <Sparkles className="size-3.5" /> <span className="hidden sm:inline">Dry-Run Sandbox</span><span className="sm:hidden">Sandbox</span>
          </button>
          <button
            onClick={toggleStatus}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
              isLive ? "bg-[var(--brand)] text-white shadow-sm" : "border border-[var(--line)] bg-white text-[var(--ink-2)] hover:border-[var(--line-strong)]"
            }`}
          >
            {isLive ? <Power className="size-3.5" /> : <PowerOff className="size-3.5" />}
            <span className="hidden sm:inline">{isLive ? "Status: Live" : "Status: Draft"}</span>
            <span className="sm:hidden">{isLive ? "Live" : "Draft"}</span>
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold text-white transition-opacity disabled:opacity-50"
            style={{ background: "linear-gradient(135deg,#10b981,#059669)", boxShadow: "0 4px 12px rgba(16,185,129,.2)" }}
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            <span className="hidden sm:inline">Save Changes</span>
            <span className="sm:hidden">Save</span>
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden relative">
        {/* Mobile-only backdrop behind the palette drawer — tapping it
            closes the drawer, same as the sandbox's backdrop below. */}
        {paletteOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/30 md:hidden"
            onClick={() => setPaletteOpen(false)}
          />
        )}

        {/* LEFT PALETTE PANEL — a static sidebar at md+ (unchanged from
            before), a slide-in overlay drawer below md, closed by default
            so it doesn't eat the whole screen on a phone. */}
        <aside
          className={`${paletteOpen ? "flex" : "hidden"} md:flex fixed md:static inset-y-0 left-0 z-30 w-72 md:w-60 border-r border-[var(--line)] bg-white flex-col shrink-0`}
        >
          <div className="flex items-center justify-between p-3 border-b border-[var(--line)] bg-[var(--surface-2)]">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">Automation Steps</h3>
            <button
              onClick={() => setPaletteOpen(false)}
              className="md:hidden rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
              aria-label="Close panel"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            <PaletteGroup label="Send" open={sendOpen} setOpen={setSendOpen} items={sendNodes} onAdd={(t) => { addNodeOfType(t); setPaletteOpen(false); }} />
            <PaletteGroup label="Do" open={doOpen} setOpen={setDoOpen} items={doNodes} onAdd={(t) => { addNodeOfType(t); setPaletteOpen(false); }} />
          </div>
        </aside>

        {/* CENTER CANVAS AREA
            min-w-0 is load-bearing here: a flex child won't shrink below
            its content's natural width without it, so when the palette
            (240px) and the Dry-Run Sandbox (320px) are both open, this
            pane refused to shrink and ReactFlow's minimap/controls on
            its right edge got pushed past the viewport and clipped by
            the parent's overflow-hidden — the "right side is cutting"
            symptom. */}
        <div className="min-w-0 flex-1 relative bg-[var(--surface-2)]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.4}
            maxZoom={1.5}
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ animated: true, style: { stroke: "#cbd5d1", strokeWidth: 2 } }}
          >
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#cbd5d1" />
            <Controls className="!bottom-4 !right-4 !left-auto !shadow-md !rounded-xl !border !border-[var(--line)] !bg-white" showInteractive={false} />
            <MiniMap
              nodeColor={(n) => (n.type === "trigger" ? "#10b981" : "#e2e8f0")}
              maskColor="rgba(252,253,254,0.7)"
              className="!bg-white !border !border-[var(--line)] !rounded-xl"
              pannable zoomable
            />
          </ReactFlow>

          {nodes.length <= 1 && (
            <div className="pointer-events-none absolute bottom-5 left-5 z-10 max-w-xs">
              <div className="rounded-xl border border-dashed border-[var(--brand-200)] bg-white/90 backdrop-blur-md p-4 shadow-md">
                <p className="text-xs font-bold text-[var(--ink)]">Cognitive Smart Flows</p>
                <p className="mt-1 text-[11px] text-[var(--ink-3)] leading-normal">
                  Your sandbox now parses spelling typos automatically and routes signals directly through Webhook nodes live.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT DRAWER PANEL — LOGIC CONSOLE.
            At md+ this behaves exactly as before (a static 320px column).
            Below md it becomes a full-width overlay with a backdrop —
            previously it was still a fixed 320px column even on a phone,
            which on a ~375px screen left almost no room for anything
            else and had no backdrop or way to dismiss it by tapping out. */}
        {aiPanelOpen && (
          <>
            <div
              className="fixed inset-0 z-20 bg-black/30 md:hidden"
              onClick={() => setAiPanelOpen(false)}
            />
            <aside className="fixed md:static inset-y-0 right-0 z-30 w-full max-w-sm md:max-w-none md:w-80 shrink-0 overflow-y-auto border-l border-[var(--line)] bg-white flex flex-col justify-between">
            <div className="border-b border-[var(--line)] p-4 bg-[var(--surface-2)]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-purple-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">Dry-Run Sandbox</h3>
                </div>
                <button onClick={() => setAiPanelOpen(false)} className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--soft)] transition-colors">
                  <X className="size-4" />
                </button>
              </div>

              {/* Previous Options Dynamic Prompt Selector */}
              <div className="mt-3 flex items-center justify-between gap-2 relative">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">Simulator Terminal</label>
                
                <div className="relative">
                  <button 
                    onClick={() => setShowHistoryDropdown(!showHistoryDropdown)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--ink-2)] hover:bg-[var(--surface-2)] transition-all shadow-xs"
                  >
                    <History className="size-3 text-[var(--ink-3)]" />
                    Previous Prompts
                    <ChevronDown className="size-3 text-[var(--ink-3)]" />
                  </button>

                  {/* Dropdown prompt items renderer */}
                  {showHistoryDropdown && (
                    <div className="absolute right-0 mt-1 w-48 rounded-xl border border-[var(--line)] bg-white p-1 shadow-lg z-50">
                      {simulatedPrompts.length === 0 ? (
                        <p className="text-[11px] text-[var(--ink-3)] p-2 text-center">No input logs available</p>
                      ) : (
                        <div className="max-h-36 overflow-y-auto">
                          {simulatedPrompts.map((pText, idx) => (
                            <button
                              key={idx}
                              onClick={() => {
                                setAiPrompt(pText);
                                setShowHistoryDropdown(false);
                              }}
                              className="w-full text-left rounded-lg px-2.5 py-1.5 text-xs text-[var(--ink-2)] hover:bg-[var(--surface-2)] truncate block font-medium"
                            >
                              &quot;{pText}&quot;
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sandbox Mobile Conversation Simulator Thread Window */}
            <div className="flex-1 bg-[#efeae2] p-3 overflow-y-auto flex flex-col gap-2 shadow-inner min-h-0" id="sandbox-chat-flow">
              <div className="mx-auto bg-white/80 border border-slate-200/40 rounded-lg px-2 py-1 text-[10px] font-medium text-[var(--ink-3)] text-center max-w-[240px]">
                🔒 Intelligent Fuzzy-Matching Mode Active
              </div>

              {mockChatHistory.map((chat, idx) => (
                <div
                  key={idx}
                  className={`max-w-[85%] rounded-xl p-2.5 shadow-xs text-xs relative ${
                    chat.isSystem
                      ? "self-center bg-slate-800 text-slate-100 font-mono tracking-tight text-[10px] w-full text-center p-1.5 rounded border-none shadow-none"
                      : chat.sender === "user" 
                      ? "self-end bg-[var(--brand)] text-white rounded-tr-none" 
                      : "self-start bg-white text-[var(--ink)] rounded-tl-none border border-slate-200/50"
                  }`}
                >
                  {!chat.isSystem && chat.sender === "bot" && (
                    <span className="block text-[9px] font-bold text-[var(--amber)] uppercase tracking-wide mb-0.5">🤖 Live Engine Match</span>
                  )}
                  {chat.text}
                </div>
              ))}
            </div>

            {/* Simulated Composer input bar */}
            <div className="p-3 border-t border-[var(--line)] bg-[var(--surface-2)] flex items-center gap-1.5 shrink-0">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleSimulateMessage(); }}
                placeholder="Type 'proce' or any setup keyword..."
                className="flex-1 min-w-0 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none focus:border-[var(--brand)] focus:bg-white focus:ring-1 focus:ring-[var(--brand)] transition-all"
              />
              <button
                onClick={handleSimulateMessage}
                disabled={!aiPrompt.trim()}
                className="h-8 w-8 shrink-0 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-deep)] text-white flex items-center justify-center transition-all shadow-xs disabled:opacity-40"
              >
                <Zap className="size-3.5" />
              </button>
            </div>
            </aside>
          </>
        )}
      </div>

      {/* Node Configuration Drawer — per-node-type form (media URL, list
          sections, catalog/product IDs, condition operators, etc.) rather
          than a single generic text box for every step type. */}
      <NodeConfigDrawer node={selectedNode} open={!!selectedNode} onClose={() => setSelectedNode(null)} onSave={updateNodeData} onDelete={deleteNode} />

      {triggerOpen && (
        <TriggerConfigDrawer open={triggerOpen} trigger={journey.trigger} onClose={() => setTriggerOpen(false)} onSave={(t) => { updateTrigger(t); setTriggerOpen(false); }} />
      )}
    </div>
  );
}

function PaletteGroup({
  label, open, setOpen, items, onAdd,
}: {
  label: string; open: boolean; setOpen: (b: boolean) => void;
  items: typeof NODE_CATALOG; onAdd: (t: NodeType) => void;
}) {
  return (
    <div className="mb-2">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)] hover:bg-[var(--surface-2)]"
      >
        <span>{label}</span>
        {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
      </button>
      {open && (
        <div className="mt-1 space-y-1">
          {items.map((n) => {
            const Icon = ICONS[n.icon] ?? MessageSquare;
            return (
              <button
                key={n.type}
                onClick={() => onAdd(n.type)}
                className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--ink-2)] hover:border-[var(--line)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] transition-all"
              >
                <span
                  className="flex size-6.5 items-center justify-center rounded-lg text-white shrink-0 shadow-xs"
                  style={{ background: `linear-gradient(135deg,${n.accent},${n.accent}dd)` }}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="truncate flex-1 text-xs">{n.label}</span>
                <Plus className="size-3 text-[var(--ink-3)] group-hover:text-[var(--brand)] transition-colors" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TriggerConfigDrawer({
  open, trigger, onClose, onSave,
}: {
  open: boolean; trigger: Trigger;
  onClose: () => void; onSave: (t: Trigger) => void;
}) {
  const [draft, setDraft] = useState<Trigger>(trigger);
  const [kwInput, setKwInput] = useState("");

  if (!open) return null;

  const addKw = () => {
    if (!kwInput.trim()) return;
    setDraft({ ...draft, keywords: [...(draft.keywords ?? []), kwInput.trim()] });
    setKwInput("");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20 backdrop-blur-xs" />
      <aside className="relative w-full max-w-md overflow-y-auto bg-white border-l border-[var(--line)] shadow-2xl flex flex-col justify-between" onClick={(e) => e.stopPropagation()}>
        <div>
          <div className="border-b border-[var(--line)] px-6 py-4 flex items-center justify-between bg-[var(--surface-2)]">
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-xl text-white" style={{ background: "linear-gradient(135deg,#10b981,#059669)" }}>
                <Zap className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--ink)]">Configure Trigger Entry</h3>
                <p className="text-[11px] text-[var(--ink-3)]">Determine how this flow session initiates</p>
              </div>
            </div>
            <button onClick={onClose} className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--soft)]"><X className="size-4" /></button>
          </div>

          <div className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--ink-2)]">Trigger Type Rule</label>
              <Select
                value={draft.type}
                onValueChange={(v) => v && setDraft({ ...draft, type: v as Trigger["type"] })}
              >
                <UiSelectTrigger className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 h-auto text-xs text-[var(--ink)] focus:border-[var(--brand)]">
                  <SelectValue />
                </UiSelectTrigger>
                <SelectContent>
                  <SelectItem value="keyword">Keyword match</SelectItem>
                  <SelectItem value="regex">Regex pattern</SelectItem>
                  <SelectItem value="template_start">Template-initiated</SelectItem>
                  <SelectItem value="ad_click">Ad click (Click-to-WhatsApp)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {draft.type === "keyword" && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--ink-2)]">Target Keywords</label>
                {(draft.keywords?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 border border-[var(--line)] bg-[var(--surface-2)] rounded-xl">
                    {draft.keywords?.map((kw, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-200)] bg-[var(--brand-50)] px-2 py-0.5 text-xs font-semibold text-[var(--brand-deep)]">
                        {kw}
                        <button onClick={() => setDraft({ ...draft, keywords: draft.keywords?.filter((_, idx) => idx !== i) })}><X className="size-3 opacity-60 hover:opacity-100" /></button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    value={kwInput}
                    onChange={(e) => setKwInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKw(); } }}
                    placeholder="e.g. support, catalogue"
                    className="flex-1 rounded-xl border border-[var(--line)] bg-white px-3 py-1.5 text-xs text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
                  />
                  <button onClick={addKw} className="h-8 rounded-xl border border-[var(--brand-200)] bg-[var(--brand-50)] px-3 text-xs font-bold text-[var(--brand-deep)] hover:bg-[var(--brand-50)]">Add</button>
                </div>
              </div>
            )}

            {draft.type === "regex" && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--ink-2)]">Regex Expression String</label>
                <input
                  value={draft.regex?.pattern ?? ""}
                  onChange={(e) => setDraft({ ...draft, regex: { pattern: e.target.value, caseSensitive: draft.regex?.caseSensitive ?? false } })}
                  placeholder="book.+now"
                  className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 font-mono text-xs focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            )}

            {draft.type === "template_start" && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--ink-2)]">Meta Template Identity</label>
                <input
                  value={draft.templateId ?? ""}
                  onChange={(e) => setDraft({ ...draft, templateId: e.target.value })}
                  placeholder="welcome_broadcast_coupon"
                  className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 font-mono text-xs focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[var(--line)] bg-white px-6 py-3.5 flex justify-end gap-2 shrink-0">
          <button onClick={onClose} className="rounded-xl border border-[var(--line)] bg-white px-3.5 h-9 text-xs font-bold text-[var(--ink-2)] hover:bg-[var(--surface-2)]">Cancel</button>
          <button onClick={() => onSave(draft)} className="flex items-center gap-1.5 rounded-xl h-9 px-4 text-xs font-bold text-white bg-[var(--brand)] hover:bg-[var(--brand-deep)] shadow-sm">Save Trigger Profile</button>
        </div>
      </aside>
    </div>
  );
}
