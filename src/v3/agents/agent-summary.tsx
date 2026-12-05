"use client";

// The four tiles at the top of the AI Agents page.
//   Live agents · Chats handled · Solved without a person · Waiting for your review

import type { AgentStatsMap } from "./agents-data";

export function AgentSummary({
  total, live, stats, loading,
}: { total: number; live: number; stats: AgentStatsMap; loading: boolean }) {
  const rows = Object.values(stats).filter((s): s is NonNullable<typeof s> => !!s);
  const chats = rows.reduce((a, s) => a + s.chats, 0);
  const solved = chats ? Math.round(rows.reduce((a, s) => a + s.solvedPct * s.chats, 0) / chats) : null;

  const tiles = [
    { tone: "violet", k: "Live agents", v: String(live), s: `of ${total} created` },
    { tone: "green", k: "Chats handled", v: loading ? "…" : chats.toLocaleString("en-IN"), s: "last 30 days" },
    { tone: "blue", k: "Solved without a person", v: loading ? "…" : solved == null ? "—" : `${solved}%`, s: "average" },
    // The app has no "approve before sending" flow yet, so there is nothing to count.
    { tone: "amber", k: "Waiting for your review", v: "—", s: "Review mode coming soon" },
  ];

  return (
    <div className="ag3-sum" aria-label="Agents summary">
      {tiles.map((t) => (
        <div key={t.k} className={`ag3-box ${t.tone}`}>
          <div className="k">{t.k}</div>
          <div className="v">{t.v}</div>
          <div className="s">{t.s}</div>
        </div>
      ))}
    </div>
  );
}
