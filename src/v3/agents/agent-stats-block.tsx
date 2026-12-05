"use client";

// Shown on each agent card, between the capability tags and the Configure button.
//   Chats · 30 days   612
//   Solved alone      88%

import type { AgentStats } from "./agents-data";

// Thin bars, one per day (last 7 days). Same look as the approved design.
function Spark({ values }: { values: number[] }) {
  const mx = Math.max(...values, 1);
  return (
    <svg className="ag3-spark" viewBox="0 0 70 30" preserveAspectRatio="none" aria-hidden="true">
      {values.map((y, i) => {
        const h = Math.max((y / mx) * 28, 1.5);
        return <rect key={i} x={i * 10 + 1} y={30 - h} width={7} height={h} rx={1.5} />;
      })}
    </svg>
  );
}

export function AgentStatsBlock({
  stats, loading, isWhatsAppAgent,
}: { stats: AgentStats | null | undefined; loading: boolean; isWhatsAppAgent: boolean }) {
  if (loading) {
    return (
      <div className="ag3-stats none" aria-busy="true">
        <div><small>Chats · 30 days</small><b>…</b></div>
        <div><small>Solved alone</small><b>…</b></div>
      </div>
    );
  }
  if (!stats) {
    return (
      <div className="ag3-stats none">
        <div><small>Chats · 30 days</small><b>—</b></div>
        <div><small>Solved alone</small><b>—</b></div>
        <p className="ag3-note">
          {isWhatsAppAgent
            ? "No replies yet."
            : "Numbers appear once this agent answers your WhatsApp (see “Who answers WhatsApp?”)."}
        </p>
      </div>
    );
  }
  return (
    <div className="ag3-stats">
      <div><small>Chats · 30 days</small><b>{stats.chats.toLocaleString("en-IN")}</b></div>
      <div><small>Solved alone</small><b>{stats.solvedPct}%</b></div>
      <Spark values={stats.spark} />
    </div>
  );
}
