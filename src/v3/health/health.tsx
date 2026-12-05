"use client";

// src/v3/health/health.tsx — System health page, v3 look (design/perfchat-ui-v3/health.html).
// Same table (health_findings) and the same "mark as handled" update as the old page.
// New: summary tiles, an Open / Handled switch (handled items of the last 30 days are
// loaded too), and animated cards. The "Scan now" button of the prototype is not here:
// the check runs on a daily cron and there is no endpoint to start it from the page.

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { AlertTriangle, AlertCircle, Info, CheckCircle2, Loader2 } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./health.css";

interface Finding {
  id: string;
  code: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string | null;
  count: number;
  detected_at: string;
  resolved_at: string | null;
}

const SEV = {
  critical: { icon: AlertCircle, label: "Needs attention" },
  warning: { icon: AlertTriangle, label: "Worth checking" },
  info: { icon: Info, label: "For information" },
} as const;
const ORDER = { critical: 0, warning: 1, info: 2 } as const;

export function HealthV3() {
  const supabase = useMemo(() => createClient(), []);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState<string | null>(null);
  const [view, setView] = useState<"open" | "done">("open");

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data, error } = await supabase
      .from("health_findings")
      .select("id, code, severity, title, detail, count, detected_at, resolved_at")
      .eq("tenant_id", user.id)
      // open ones, plus handled ones from the last 30 days
      .or(`resolved_at.is.null,resolved_at.gte.${since}`)
      .order("detected_at", { ascending: false })
      .limit(100);
    if (error) {
      // Most likely the migration has not been run yet. Say so rather than
      // showing an empty page that looks like good news.
      toast.error(
        /does not exist|schema cache/i.test(error.message) ? "Run migration 025 to enable health checks" : error.message,
      );
    }
    setFindings((data ?? []) as Finding[]);
    setLoading(false);
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);

  async function dismiss(id: string) {
    setClearing(id);
    try {
      const at = new Date().toISOString();
      const { error } = await supabase.from("health_findings").update({ resolved_at: at }).eq("id", id);
      if (error) { toast.error(error.message); return; }
      setFindings((f) => f.map((x) => (x.id === id ? { ...x, resolved_at: at } : x)));
      toast.success("Marked as handled");
    } finally {
      setClearing(null);
    }
  }

  const open = findings.filter((f) => !f.resolved_at);
  const count = (s: Finding["severity"]) => open.filter((f) => f.severity === s).length;
  const list = (view === "open" ? open : findings.filter((f) => f.resolved_at))
    .slice().sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="size-6 animate-spin" style={{ color: "var(--brand)" }} /></div>;
  }

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="System health"
        subtitle={open.length ? `${open.length} thing${open.length === 1 ? "" : "s"} to look at` : "All clear"}
        actions={
          <div className="hl3-seg" role="group" aria-label="Show">
            <button type="button" className={view === "open" ? "on" : ""} onClick={() => setView("open")}>Open</button>
            <button type="button" className={view === "done" ? "on" : ""} onClick={() => setView("done")}>Handled</button>
          </div>
        }
      />

      <div className="v3-tiles c3">
        {([["rose", "critical"], ["amber", "warning"], ["blue", "info"]] as const).map(([tone, sev], i) => (
          <div key={sev} className={`v3-t ${tone} v3-rise`} style={{ animationDelay: `${i * 70}ms` }}>
            <div className="k">{SEV[sev].label}</div>
            <div className="v">{count(sev)}</div>
          </div>
        ))}
      </div>

      {list.length === 0 ? (
        view === "open" ? (
          <div className="hl3-ok v3-rise">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="10" /><path d="M7.5 12.5l3 3 6-7" />
            </svg>
            <h2>Nothing to report</h2>
            <p>No customers waiting without a reply, no duplicate messages, no stalled campaigns and nothing booked outside your opening hours.</p>
          </div>
        ) : (
          <div className="v3-card v3-empty">Nothing handled yet.</div>
        )
      ) : (
        <div className="hl3-list">
          {list.map((f, i) => {
            const s = SEV[f.severity] ?? SEV.info;
            const Icon = s.icon;
            return (
              <article key={f.id} className={`hl3-f ${f.severity} v3-rise`} style={{ animationDelay: `${(i + 2) * 60}ms` }}>
                <span className="ic"><Icon size={18} aria-hidden /></span>
                <div className="bd">
                  <small className="k">{s.label}</small>
                  <h3>{f.title}</h3>
                  {f.detail && <p>{f.detail}</p>}
                  <div className="meta">
                    <span>Detected {new Date(f.detected_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                    {f.count > 1 && <span>{f.count} affected</span>}
                  </div>
                </div>
                {f.resolved_at ? (
                  <span className="v3-chip ok">Handled</span>
                ) : (
                  <button type="button" className="hl3-btn" onClick={() => dismiss(f.id)} disabled={clearing === f.id} title="Mark as handled">
                    {clearing === f.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Mark as handled
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="hl3-foot">
        Checks run once a day. Handled items stay in the Handled tab for 30 days. If the underlying problem is still there, it is reported again on the next run.
      </p>
    </div>
  );
}
