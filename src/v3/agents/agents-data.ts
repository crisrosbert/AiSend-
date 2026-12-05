"use client";

// src/v3/agents/agents-data.ts
//
// Per-agent numbers for the AI Agents page: chats in the last 30 days and the
// share of those chats that never needed a person.
//
// ── WHAT IS REAL, AND WHAT IS NOT ──
// `messages` / `conversations` have no column that links a chat to an AI agent,
// so there is no way to count "chats per agent" in general. The one link that
// DOES exist is whatsapp_config.whatsapp_agent_id: the agent chosen under
// "Who answers WhatsApp?". Bot replies on the WhatsApp number belong to it.
//
//   chats        = distinct conversations with at least one bot reply, last 30 days
//   solved alone = share of those with NO message from a human teammate
//
// Weekly / daily series come from the same query (last 8 weeks of bot replies).
// So stats exist for that one agent. Every other agent gets `null` and the card
// shows a dash instead of an invented number. When agent_id is added to
// conversations, replace `forAgent` below with a per-agent query; nothing else
// in the UI changes.

import { useEffect, useState } from "react";
import type { createClient } from "@/lib/supabase/client";

export interface AgentStats {
  chats: number;        // last 30 days
  solvedPct: number;    // last 30 days
  spark: number[];      // chats per day, last 7 days (oldest first)
  weekly: number[];     // chats per week, last 8 weeks (oldest first)
  deltaPts: number | null; // solved% this week minus last week (null = not enough data)
}
export type AgentStatsMap = Record<string, AgentStats | null>;

type Db = ReturnType<typeof createClient>;
const PAGE = 1000;
const MAX_PAGES = 20; // up to 20,000 recent messages; enough for the 8-week picture
const DAY = 86400000;

export function useAgentStats(
  db: Db,
  businessId: string | null | undefined,
  agentIds: string[],
  whatsappAgentId: string,
): { stats: AgentStatsMap; loading: boolean } {
  const [stats, setStats] = useState<AgentStatsMap>({});
  const [loading, setLoading] = useState(true);
  const idsKey = agentIds.join(",");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const base: AgentStatsMap = Object.fromEntries(agentIds.map((id) => [id, null]));
      if (!businessId || !whatsappAgentId || !agentIds.includes(whatsappAgentId)) {
        if (!cancelled) { setStats(base); setLoading(false); }
        return;
      }
      const now = Date.now();
      const since = new Date(now - 56 * DAY).toISOString(); // 8 weeks
      // conversation_id → days-ago of its first bot reply; plus who talked
      const botDay = new Map<string, number>();
      const human = new Set<string>();
      for (let p = 0; p < MAX_PAGES; p++) {
        const { data, error } = await db
          .from("messages")
          .select("conversation_id, sender_type, created_at")
          .eq("business_id", businessId)
          .in("sender_type", ["bot", "agent"])
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .range(p * PAGE, p * PAGE + PAGE - 1);
        if (error || !data) break;
        for (const r of data as { conversation_id: string; sender_type: string; created_at: string }[]) {
          if (r.sender_type === "agent") { human.add(r.conversation_id); continue; }
          const d = Math.floor((now - new Date(r.created_at).getTime()) / DAY);
          const prev = botDay.get(r.conversation_id);
          if (prev === undefined || d < prev) botDay.set(r.conversation_id, d);
        }
        if (data.length < PAGE) break;
      }
      // Bucket each chat by its LATEST bot reply day.
      const within = (maxDays: number, minDays = 0) =>
        [...botDay].filter(([, d]) => d >= minDays && d < maxDays).map(([id]) => id);
      const pct = (ids: string[]) =>
        ids.length ? Math.round((ids.filter((id) => !human.has(id)).length / ids.length) * 100) : null;
      const m30 = within(30);
      const weekly = Array.from({ length: 8 }, (_, i) => within(7 * (8 - i), 7 * (7 - i)).length);
      const spark = Array.from({ length: 7 }, (_, i) => within(7 - i, 6 - i).length);
      const thisW = pct(within(7)), lastW = pct(within(14, 7));
      base[whatsappAgentId] = {
        chats: m30.length,
        solvedPct: pct(m30) ?? 0,
        spark, weekly,
        deltaPts: thisW != null && lastW != null ? thisW - lastW : null,
      };
      if (!cancelled) { setStats(base); setLoading(false); }
    }
    void run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, businessId, idsKey, whatsappAgentId]);

  return { stats, loading };
}
