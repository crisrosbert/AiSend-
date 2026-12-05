"use client";

// src/v3/automations/automations.tsx — Automation Rules list, v3 look (design/perfchat-ui-v3/automations.html).
// Same actions as the old page: load, pause/activate (PATCH), duplicate, delete, open edit / run history,
// quick-start templates. New: summary tiles, trigger filter, a trigger → action chain on each card and a
// 14-day run sparkline (read from automation_logs; failed runs get a red dot).

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Zap, Plus, MoreVertical, Copy, Pencil, Trash2, FileText, MessageCircle, Clock, Users,
  PhoneCall, Loader2, Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Automation, AutomationStepType } from "@/types";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/ui/page-head";
import { AUTOMATION_TEMPLATES, type TemplateSlug } from "@/lib/automations/templates";
import { triggerMeta, formatRelative } from "@/lib/automations/trigger-meta";
import { useBusiness } from "@/hooks/use-business";
import "@/v3/shared/shared-v3.css";
import "./automations.css";

const TEMPLATE_ORDER: TemplateSlug[] = ["welcome_message", "out_of_office", "lead_qualifier", "follow_up_reminder"];
const TEMPLATE_ICON: Record<TemplateSlug, typeof Zap> = {
  welcome_message: MessageCircle, out_of_office: Clock, lead_qualifier: Users, follow_up_reminder: PhoneCall,
};

const STEP_LABEL: Record<AutomationStepType, string> = {
  send_message: "Send a message",
  send_template: "Send a template",
  add_tag: "Add a tag",
  remove_tag: "Remove a tag",
  assign_conversation: "Assign the conversation",
  update_contact_field: "Update a contact field",
  create_deal: "Create a deal",
  wait: "Wait",
  condition: "Check a condition",
  send_webhook: "Call a webhook",
  close_conversation: "Close the conversation",
};

interface RunInfo { days: number[]; failedDays: boolean[]; total14: number; failed14: number }
const DAYS = 14;

export function AutomationsV3() {
  const router = useRouter();
  const { businessId, loading: businessLoading } = useBusiness();
  const [automations, setAutomations] = useState<Automation[] | null>(null);
  const [steps, setSteps] = useState<Record<string, AutomationStepType[]>>({});
  const [runs, setRuns] = useState<Record<string, RunInfo>>({});
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Automation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  const [trig, setTrig] = useState("all");

  const load = useCallback(async () => {
    try {
      if (businessLoading) return;
      if (!businessId) { setAutomations([]); return; }
      const supabase = createClient();
      const { data, error: fetchErr } = await supabase
        .from("automations").select("*").eq("business_id", businessId).order("created_at", { ascending: false });
      if (fetchErr) throw fetchErr;
      const list = (data ?? []) as Automation[];
      setAutomations(list);
      if (list.length === 0) return;

      // The extras (chain + sparkline) must never break the list, so errors here are ignored.
      const ids = list.map((a) => a.id);
      const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
      const [stepRes, logRes] = await Promise.all([
        supabase.from("automation_steps").select("automation_id, step_type, position").in("automation_id", ids).order("position"),
        supabase.from("automation_logs").select("automation_id, status, created_at").in("automation_id", ids).gte("created_at", since).limit(5000),
      ]);
      const sm: Record<string, AutomationStepType[]> = {};
      for (const r of (stepRes.data ?? []) as { automation_id: string; step_type: AutomationStepType }[]) (sm[r.automation_id] ??= []).push(r.step_type);
      setSteps(sm);
      const rm: Record<string, RunInfo> = {};
      const today = new Date(); today.setHours(0, 0, 0, 0);
      for (const r of (logRes.data ?? []) as { automation_id: string; status: string; created_at: string }[]) {
        const back = Math.floor((today.getTime() - new Date(new Date(r.created_at).setHours(0, 0, 0, 0)).getTime()) / 86_400_000);
        if (back < 0 || back >= DAYS) continue;
        const info = (rm[r.automation_id] ??= { days: Array(DAYS).fill(0), failedDays: Array(DAYS).fill(false), total14: 0, failed14: 0 });
        info.days[DAYS - 1 - back] += 1; info.total14 += 1;
        if (r.status === "failed") { info.failedDays[DAYS - 1 - back] = true; info.failed14 += 1; }
      }
      setRuns(rm);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations");
    }
  }, [businessId, businessLoading]);
  useEffect(() => { void load(); }, [load]);

  async function toggleActive(a: Automation, next: boolean) {
    setAutomations((prev) => prev?.map((x) => (x.id === a.id ? { ...x, is_active: next } : x)) ?? prev);
    const res = await fetch(`/api/automations/${a.id}`, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ is_active: next }),
    });
    if (!res.ok) {
      setAutomations((prev) => prev?.map((x) => (x.id === a.id ? { ...x, is_active: !next } : x)) ?? prev);
      const body = await res.json().catch(() => ({}));
      toast.error(body?.error ?? "Failed to update");
      return;
    }
    toast.success(next ? "Rule activated" : "Rule paused");
  }
  async function duplicate(a: Automation) {
    const res = await fetch(`/api/automations/${a.id}/duplicate`, { method: "POST" });
    if (!res.ok) { const b = await res.json().catch(() => ({})); toast.error(b?.error ?? "Failed to duplicate"); return; }
    toast.success("Rule duplicated");
    void load();
  }
  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/automations/${pendingDelete.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) { const b = await res.json().catch(() => ({})); toast.error(b?.error ?? "Failed to delete"); return; }
    toast.success("Rule deleted");
    setPendingDelete(null);
    void load();
  }

  const trigTypes = useMemo(() => [...new Set((automations ?? []).map((a) => a.trigger_type))], [automations]);

  if (error) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10">
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Couldn&apos;t load your rules</b>
          {error}
          <div style={{ marginTop: 12 }}><Button onClick={() => window.location.reload()}>Try again</Button></div>
        </div>
      </div>
    );
  }
  if (automations === null) {
    return <div className="flex items-center justify-center gap-2 py-20" style={{ color: "var(--ink-3)" }}><Loader2 size={20} className="animate-spin" /> Loading rules…</div>;
  }

  const q = query.trim().toLowerCase();
  const visible = automations.filter((a) =>
    (trig === "all" || a.trigger_type === trig) &&
    (!q || a.name.toLowerCase().includes(q) || (a.description ?? "").toLowerCase().includes(q)));
  const live = automations.filter((a) => a.is_active).length;
  const totalRuns = automations.reduce((s, a) => s + (a.execution_count ?? 0), 0);
  const neverRun = automations.filter((a) => (a.execution_count ?? 0) === 0).length;
  const showTemplates = automations.length < 3;

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Automation Rules"
        subtitle="Background workflows that react to WhatsApp events: tag, assign, follow up."
        actions={<Button onClick={() => router.push("/automations/new")}><Plus size={14} /> Create rule</Button>}
      />

      {automations.length > 0 && (
        <div className="v3-tiles">
          <div className="v3-t green"><div className="k">Live rules</div><div className="v">{live}</div><div className="s">running now</div></div>
          <div className="v3-t blue"><div className="k">Paused</div><div className="v">{automations.length - live}</div><div className="s">turned off</div></div>
          <div className="v3-t violet"><div className="k">Total runs</div><div className="v">{totalRuns.toLocaleString("en-IN")}</div><div className="s">all time</div></div>
          <div className="v3-t amber"><div className="k">Never run</div><div className="v">{neverRun}</div><div className="s">{neverRun ? "trigger may never match" : "all have run"}</div></div>
        </div>
      )}

      {automations.length > 0 && (
        <div className="au3-bar">
          <label className="v3-search">
            <Search size={15} aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search rules…" aria-label="Search rules" />
          </label>
          <div className="v3-pills">
            <button type="button" aria-pressed={trig === "all"} onClick={() => setTrig("all")}>All<b>{automations.length}</b></button>
            {trigTypes.map((t) => (
              <button key={t} type="button" aria-pressed={trig === t} onClick={() => setTrig(t)}>
                {triggerMeta(t).label}<b>{automations.filter((a) => a.trigger_type === t).length}</b>
              </button>
            ))}
          </div>
        </div>
      )}

      {showTemplates && (
        <section className="au3-tpls">
          <h2>Quick start</h2>
          <div className="grid">
            {TEMPLATE_ORDER.map((slug) => {
              const t = AUTOMATION_TEMPLATES[slug];
              const Icon = TEMPLATE_ICON[slug];
              return (
                <button key={slug} type="button" className="au3-tpl" onClick={() => router.push(`/automations/new?template=${slug}`)}>
                  <span className="ic"><Icon size={17} /></span>
                  <span><strong>{t.name}</strong><small>{t.description}</small></span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {automations.length === 0 ? (
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>No rules yet</b>
          Start from a quick-start above, or build one from scratch.
          <div style={{ marginTop: 12 }}><Button onClick={() => router.push("/automations/new")}><Plus size={14} /> Create rule</Button></div>
        </div>
      ) : visible.length === 0 ? (
        <div className="v3-card v3-empty">Nothing matches. Try a different search or filter.</div>
      ) : (
        <div className="au3-grid">
          {visible.map((a, i) => (
            <RuleCard key={a.id} a={a} index={i} steps={steps[a.id] ?? []} run={runs[a.id]}
              onToggle={(next) => toggleActive(a, next)}
              onEdit={() => router.push(`/automations/${a.id}/edit`)}
              onDuplicate={() => duplicate(a)}
              onLogs={() => router.push(`/automations/${a.id}/logs`)}
              onDelete={() => setPendingDelete(a)} />
          ))}
        </div>
      )}

      <Dialog open={!!pendingDelete} onOpenChange={(v) => !v && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete rule</DialogTitle>
            <DialogDescription>
              This permanently removes <strong>{pendingDelete?.name}</strong> and its run history. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingDelete(null)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RuleCard({ a, index, steps, run, onToggle, onEdit, onDuplicate, onLogs, onDelete }: {
  a: Automation; index: number; steps: AutomationStepType[]; run: RunInfo | undefined;
  onToggle: (next: boolean) => void; onEdit: () => void; onDuplicate: () => void; onLogs: () => void; onDelete: () => void;
}) {
  const meta = triggerMeta(a.trigger_type);
  const runs = a.execution_count ?? 0;
  const live = a.is_active;
  const first = steps[0];
  return (
    <article className={`au3-item v3-rise${live ? " on" : ""}`} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
      <div className="au3-head">
        <span className="au3-ic"><Zap size={18} aria-hidden /></span>
        <div className="ttl">
          <b title={a.name}>{a.name}</b>
          <span className="st"><i />{live ? "Live" : "Paused"}{a.description ? ` · ${a.description}` : ` · created ${formatRelative(a.created_at)}`}</span>
        </div>
        <label className="sw" title={live ? "Pause rule" : "Activate rule"}>
          <input type="checkbox" role="switch" checked={live} onChange={() => onToggle(!live)} aria-label={live ? "Pause rule" : "Activate rule"} />
          <i />
        </label>
        <DropdownMenu>
          <DropdownMenuTrigger className="au3-kebab" aria-label="More actions"><MoreVertical size={15} /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={onLogs}><FileText className="h-4 w-4" /> Run history</DropdownMenuItem>
            <DropdownMenuItem onClick={onDuplicate}><Copy className="h-4 w-4" /> Duplicate</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onDelete} className="text-red-600"><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="au3-chain">
        <div className="au3-node"><span className="nic"><Zap size={14} /></span><div><small>WHEN</small><b>{meta.label}</b></div></div>
        <div className="au3-link" />
        <div className="au3-node">
          <span className="nic act"><Zap size={14} /></span>
          <div>
            <small>THEN</small>
            <b>{first ? STEP_LABEL[first] ?? first : "No steps yet"}</b>
            {steps.length > 1 && <em><span>+{steps.length - 1} more step{steps.length > 2 ? "s" : ""}</span></em>}
          </div>
        </div>
      </div>

      <div className="au3-runs">
        <div>
          <Spark run={run} />
          <div className="cap"><span>14 days ago</span><span>today</span></div>
        </div>
        <div className="nums">
          <b className={runs === 0 ? "low" : ""}>{runs.toLocaleString("en-IN")}</b>
          {runs === 0 ? "Never run" : `run${runs === 1 ? "" : "s"}`}
          <br />Last fired {formatRelative(a.last_executed_at)}
        </div>
      </div>

      {runs === 0 && live && (
        <div className="au3-warn">This rule is live but has never run. Its trigger may not match any event yet.</div>
      )}
      {run && run.failed14 > 0 && (
        <div className="au3-warn bad">{run.failed14} failed run{run.failed14 === 1 ? "" : "s"} in the last 14 days. <button type="button" onClick={onLogs}>See history</button></div>
      )}
    </article>
  );
}

function Spark({ run }: { run: RunInfo | undefined }) {
  const W = 140, H = 44;
  if (!run || run.total14 === 0) {
    return <svg className="au3-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden><line className="flat" x1="0" x2={W} y1={H - 6} y2={H - 6} /></svg>;
  }
  const mx = Math.max(...run.days, 1);
  const X = (i: number) => (i * W) / (DAYS - 1);
  const Y = (v: number) => H - 6 - (v / mx) * (H - 14);
  let p = `M${X(0)} ${Y(run.days[0])}`;
  for (let i = 1; i < DAYS; i++) { const cx = (X(i - 1) + X(i)) / 2; p += ` C${cx} ${Y(run.days[i - 1])} ${cx} ${Y(run.days[i])} ${X(i)} ${Y(run.days[i])}`; }
  return (
    <svg className="au3-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${run.total14} runs in the last 14 days`}>
      <path className="line" d={p} />
      {run.failedDays.map((f, i) => f && <circle key={i} className="fail" cx={X(i)} cy={Y(run.days[i])} r="3.5" />)}
      <circle className="dot" cx={X(DAYS - 1)} cy={Y(run.days[DAYS - 1])} r="3.5" />
    </svg>
  );
}
