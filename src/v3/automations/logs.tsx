"use client";

// src/v3/automations/logs.tsx — Automation run history, v3 look.
// Same query as the old page (automation + last 100 automation_logs with contact);
// new: summary tiles, status filter pills, v3 list with expandable step results.

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Loader2, Pencil, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Automation, AutomationLog, AutomationLogStepResult } from "@/types";
import { PageHead } from "@/components/ui/page-head";
import { formatRelative } from "@/lib/automations/trigger-meta";
import "@/v3/shared/shared-v3.css";
import "./automations.css";

type Filter = "all" | "success" | "partial" | "failed";
const TONE: Record<string, "ok" | "wait" | "bad"> = { success: "ok", partial: "wait", failed: "bad" };

export function AutomationLogsV3({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [logs, setLogs] = useState<AutomationLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient();
        const [a, l] = await Promise.all([
          supabase.from("automations").select("*").eq("id", id).maybeSingle(),
          supabase
            .from("automation_logs")
            .select("*, contact:contacts(id, name, phone)")
            .eq("automation_id", id)
            .order("created_at", { ascending: false })
            .limit(100),
        ]);
        if (a.error) throw a.error;
        if (l.error) throw l.error;
        setAutomation(a.data as Automation | null);
        setLogs((l.data ?? []) as AutomationLog[]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load logs");
      }
    })();
  }, [id]);

  const counts = useMemo(() => {
    const c = { all: 0, success: 0, partial: 0, failed: 0 };
    for (const log of logs ?? []) {
      c.all++;
      if (log.status in c) c[log.status as Exclude<Filter, "all">]++;
    }
    return c;
  }, [logs]);

  if (error) {
    return (
      <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10">
        <PageHead title="Run history" subtitle="Could not load logs" />
        <div className="v3-card v3-empty">
          <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>Something went wrong</b>
          {error}
          <div style={{ marginTop: 12 }}><Link href="/automations" className="au3-btn">Back to automations</Link></div>
        </div>
      </div>
    );
  }

  if (!automation || logs === null) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--brand)" }} />
      </div>
    );
  }

  const shown = filter === "all" ? logs : logs.filter((l) => l.status === filter);
  const rate = counts.all ? Math.round((counts.success / counts.all) * 100) : 0;

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title={automation.name}
        subtitle="Run history · last 100 executions"
        actions={
          <>
            <Link href="/automations" className="au3-btn">← All rules</Link>
            <Link href={`/automations/${id}/edit`} className="au3-btn au3-btn-pri"><Pencil size={14} /> Edit rule</Link>
          </>
        }
      />

      <div className="v3-tiles">
        <div className="v3-t green"><div className="k">Runs</div><div className="v">{counts.all}</div><div className="s">{rate}% fully successful</div></div>
        <div className="v3-t blue"><div className="k">Successful</div><div className="v">{counts.success}</div><div className="s">all steps passed</div></div>
        <div className="v3-t amber"><div className="k">Partial</div><div className="v">{counts.partial}</div><div className="s">some steps failed</div></div>
        <div className="v3-t rose"><div className="k">Failed</div><div className="v">{counts.failed}</div><div className="s">needs a look</div></div>
      </div>

      <section className="v3-card">
        <div className="v3-hd"><h2>{shown.length} run{shown.length === 1 ? "" : "s"}</h2></div>
        <div className="v3-tools">
          <div className="v3-pills">
            {(["all", "success", "partial", "failed"] as Filter[]).map((f) => (
              <button key={f} type="button" className="au3-pill" aria-current={filter === f ? "true" : undefined} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)}<b>{counts[f]}</b>
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="v3-empty">
            <b style={{ display: "block", color: "var(--ink)", marginBottom: 4 }}>{logs.length === 0 ? "No executions yet" : "No runs with this status"}</b>
            {logs.length === 0 ? "Trigger this automation to see runs here." : "Try another filter."}
          </div>
        ) : (
          <ul className="au3-runs">
            {shown.map((log, i) => {
              const isOpen = open === log.id;
              const steps = log.steps_executed ?? [];
              const who = log.contact?.name ?? log.contact?.phone ?? "Unknown contact";
              return (
                <li key={log.id} className="au3-run">
                  <button type="button" className="au3-runhd" onClick={() => setOpen(isOpen ? null : log.id)} aria-expanded={isOpen}>
                    {isOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
                    <span className={`v3-ava p${(i % 6) + 1}`}>{who.charAt(0).toUpperCase()}</span>
                    <span className="au3-runm">
                      <b>{who}</b>
                      <small>{log.trigger_event} · {steps.length} step{steps.length === 1 ? "" : "s"}</small>
                    </span>
                    <span className={`v3-chip ${TONE[log.status] ?? "draft"}`}>{log.status}</span>
                    <span className="au3-runt">{formatRelative(log.created_at)}</span>
                  </button>
                  {isOpen && (
                    <div className="au3-runbd">
                      {log.error_message && <p className="au3-err">{log.error_message}</p>}
                      {steps.length === 0 ? (
                        <p className="au3-none">No steps recorded.</p>
                      ) : (
                        steps.map((r, k) => <StepRow key={k} result={r} />)
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function StepRow({ result }: { result: AutomationLogStepResult }) {
  const ok = result.status === "success";
  return (
    <div className="au3-step">
      <span className={`au3-sic ${ok ? "ok" : "bad"}`} aria-hidden>{ok ? <Check size={12} /> : <X size={12} />}</span>
      <b>{result.step_type}</b>
      {result.detail && <span>— {result.detail}</span>}
    </div>
  );
}
