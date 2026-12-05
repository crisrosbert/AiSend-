"use client";

// Shown on each agent card, between the capability tags and the Configure button.
//   Chats · 30 days   612
//   Solved alone      88%

import type { AgentStats } from "./agents-data";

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
    </div>
  );
}
