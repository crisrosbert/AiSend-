"use client";

// The banner under the summary tiles:
//   left  = automation score ring (how much agents solve alone, last 30 days)
//   right = chats per week (last 8 weeks) as a thin line, with a legend
// Real data exists only for the agent chosen under "Who answers WhatsApp?"
// (see agents-data.ts), so that is the line that is drawn.

import { useEffect, useRef, useState } from "react";
import type { AgentStatsMap } from "./agents-data";

const COLS = ["#00855A", "#3B6FE0", "#8B5CF6", "#F59E0B", "#0E9AA7"];
const W = 520, H = 190, N = 60;

export function AgentHero({
  agents, stats, loading,
}: {
  agents: { id: string; name: string; is_active: boolean }[];
  stats: AgentStatsMap;
  loading: boolean;
}) {
  const rows = agents
    .map((a) => ({ a, s: stats[a.id] }))
    .filter((r): r is { a: typeof r.a; s: NonNullable<typeof r.s> } => !!r.s);
  const tot = rows.reduce((t, r) => t + r.s.chats, 0);
  const score = tot ? Math.round(rows.reduce((t, r) => t + r.s.solvedPct * r.s.chats, 0) / tot) : 0;
  const solvedN = Math.round((tot * score) / 100);
  const delta = rows.length === 1 ? rows[0].s.deltaPts : null;

  // count-up animation for the number (ticks light up via CSS)
  const [shown, setShown] = useState(0);
  const played = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (played.current || matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(score); return; }
    played.current = true;
    const t0 = performance.now();
    let raf = 0;
    const f = (t: number) => {
      const p = Math.min((t - t0) / 1100, 1);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [score, loading]);

  const ticks = Array.from({ length: N }, (_, i) => {
    const ang = (i / N) * Math.PI * 1.5 + Math.PI * 0.75;
    const c = (r: number, f: (x: number) => number) => (95 + f(ang) * r).toFixed(1);
    return (
      <line key={i} className={`tk${(i / N) * 100 < score ? " f" : ""}`} style={{ ["--i" as string]: i }}
        x1={c(78, Math.cos)} y1={c(78, Math.sin)} x2={c(90, Math.cos)} y2={c(90, Math.sin)} />
    );
  });

  const mx = Math.max(1, ...rows.flatMap((r) => r.s.weekly)) * 1.1;
  const X = (i: number) => (i * W) / 7;
  const Y = (v: number) => H - 8 - (v / mx) * (H - 20);
  const path = (w: number[]) => {
    const p = w.map((v, i) => [X(i), Y(v)]);
    return p.map((q, i) => i
      ? `C${(p[i - 1][0] + q[0]) / 2} ${p[i - 1][1]} ${(p[i - 1][0] + q[0]) / 2} ${q[1]} ${q[0]} ${q[1]}`
      : `M${q[0]} ${q[1]}`).join(" ");
  };
  const live = agents.filter((a) => a.is_active);

  return (
    <div className="ag3-hero">
      <div className="ag3-hc ag3-score">
        <small className="k">Automation score · last 30 days</small>
        <h2>How much your agents handle alone</h2>
        <div className="ag3-ring">
          <svg viewBox="0 0 190 190" aria-hidden="true">{ticks}</svg>
          <b>{loading ? "…" : rows.length ? shown : "—"}</b>
        </div>
        {delta != null && (
          <span className={`ag3-delta${delta < 0 ? " down" : ""}`}>
            {delta < 0 ? "▼" : "▲"} {Math.abs(delta)} points vs last week
          </span>
        )}
        <p>
          {rows.length
            ? <>Solved <b>{solvedN.toLocaleString("en-IN")}</b> of <b>{tot.toLocaleString("en-IN")}</b> chats without a person.</>
            : "Numbers appear once an agent answers your WhatsApp."}
        </p>
      </div>

      <div className="ag3-hc">
        <small className="k">Eight weeks · live agents</small>
        <h2>Chats by agent</h2>
        <div className="ag3-chart">
          <div>
            <svg className="ag3-lines" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
              aria-label="Chats per week for each live agent">
              {[0.25, 0.5, 0.75].map((f) => <line key={f} className="gl" x1={0} x2={W} y1={H * f} y2={H * f} />)}
              {rows.map((r, i) => (
                <path key={r.a.id} className="ln" d={path(r.s.weekly)} stroke={COLS[i % COLS.length]} />
              ))}
            </svg>
            <div className="ag3-wk">{Array.from({ length: 8 }, (_, i) => <span key={i}>W{i + 1}</span>)}</div>
          </div>
          <div className="ag3-leg">
            {(live.length ? live : agents).slice(0, 5).map((a, i) => {
              const r = rows.findIndex((x) => x.a.id === a.id);
              return (
                <div key={a.id}>
                  <i style={{ background: r >= 0 ? COLS[r % COLS.length] : "var(--line-strong)" }} />
                  <span>{i + 1}. {a.name}</span>
                  <em>{r >= 0 ? rows[r].s.weekly[7].toLocaleString("en-IN") : "—"}</em>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
