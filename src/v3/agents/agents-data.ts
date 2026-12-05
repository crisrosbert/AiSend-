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
// So stats exist for that one agent. Every other agent gets `null` and the card
// shows a dash instead of an invented number. When agent_id is added to
// conversations, replace `forAgent` below with a per-agent query; nothing else
// in the UI changes.

import { useEffect, useState } from "react";
import type { createClient } from "@/lib/supabase/client";

export interface AgentStats { chats: number; solvedPct: number }
export type AgentStatsMap = Record<string, AgentStats | null>;

type Db = ReturnType<typeof createClient>;
const PAGE = 1000;
const MAX_PAGES = 10; // up to 10,000 recent messages; enough for the 30-day picture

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
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const bot = new Set<string>();
      const human = new Set<string>();
      for (let p = 0; p < MAX_PAGES; p++) {
        const { data, error } = await db
          .from("messages")
          .select("conversation_id, sender_type")
          .eq("business_id", businessId)
          .in("sender_type", ["bot", "agent"])
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .range(p * PAGE, p * PAGE + PAGE - 1);
        if (error || !data) break;
        for (const r of data as { conversation_id: string; sender_type: string }[]) {
          (r.sender_type === "bot" ? bot : human).add(r.conversation_id);
        }
        if (data.length < PAGE) break;
      }
      const chats = bot.size;
      const alone = [...bot].filter((id) => !human.has(id)).length;
      base[whatsappAgentId] = { chats, solvedPct: chats ? Math.round((alone / chats) * 100) : 0 };
      if (!cancelled) { setStats(base); setLoading(false); }
    }
    void run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, businessId, idsKey, whatsappAgentId]);

  return { stats, loading };
}
