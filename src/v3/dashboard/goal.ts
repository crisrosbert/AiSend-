// src/v3/dashboard/goal.ts
// Pure helpers: turn (prefs.goal + real/sample actuals) into what the ring shows.

import type { DashboardV3Data } from "./dashboard-types";
import { inr } from "./dashboard-types";
import type { DashPrefs, GoalMetric } from "./prefs";

export const GOAL_META: Record<GoalMetric, { name: string; ring: string; money?: boolean; select: string }> = {
  revenue: { name: "revenue", ring: "REVENUE GOAL", money: true, select: "Revenue from won deals" },
  leads: { name: "leads", ring: "LEADS GOAL", select: "New leads" },
  replies: { name: "replies", ring: "REPLIES GOAL", select: "Replies" },
  deals: { name: "deals won", ring: "DEALS GOAL", select: "Deals won" },
  sent: { name: "messages sent", ring: "SENT GOAL", select: "Messages sent" },
};

export interface GoalInfo {
  metric: GoalMetric;
  label: string;        // ring caption
  achieved: number;
  target: number;
  pct: number;          // can exceed 1
  achievedText: string; // "₹96,000 of ₹1,20,000" or "412 of 500 leads"
  left: number;
  money: boolean;
}

export const fmtGoal = (metric: GoalMetric, n: number) => (GOAL_META[metric].money ? `₹${inr(n)}` : inr(n));

export function goalInfo(prefs: DashPrefs, d: DashboardV3Data): GoalInfo | null {
  if (!prefs.goalOn) return null;
  const m = prefs.goal.m;
  const meta = GOAL_META[m];
  const achieved = d.goalActuals[m];
  const target = Math.max(1, prefs.goal.t);
  return {
    metric: m,
    label: meta.ring,
    achieved,
    target,
    pct: achieved / target,
    achievedText: meta.money ? `₹${inr(achieved)} of ₹${inr(target)}` : `${inr(achieved)} of ${inr(target)} ${meta.name}`,
    left: Math.max(target - achieved, 0),
    money: !!meta.money,
  };
}

/** Small line under the ring, depends on the metric. */
export function goalChip(metric: GoalMetric, d: DashboardV3Data): string {
  switch (metric) {
    case "revenue": return `✓ ${d.wonDealsNote}`;
    case "leads": return `✓ ${inr(d.leads.qualified)} of them are qualified`;
    case "replies": return `✓ ${d.funnel.read ? ((d.funnel.replied / d.funnel.read) * 100).toFixed(1) : "0.0"}% of people who read`;
    case "deals": return `✓ ${d.funnel.leads ? ((d.funnel.won / d.funnel.leads) * 100).toFixed(1) : "0.0"}% of leads became deals`;
    case "sent": return `✓ ${d.funnel.sent ? ((d.funnel.delivered / d.funnel.sent) * 100).toFixed(1) : "0.0"}% delivered`;
  }
}
