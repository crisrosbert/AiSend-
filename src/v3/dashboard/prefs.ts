"use client";

// src/v3/dashboard/prefs.ts
//
// Customize-dashboard preferences (section order / visibility, KPI cards, goal).
//
// STORAGE: localStorage for now (per browser, per business). To move to the
// database later, only `loadPrefs` / `savePrefs` below need to change
// (e.g. a `dashboard_prefs` table keyed by user_id + business_id).

import { useCallback, useEffect, useRef, useState } from "react";
import type { SectionKey } from "./dashboard-types";

export const SECTIONS: { key: SectionKey; label: string; hint: string }[] = [
  { key: "flow", label: "Message flow", hint: "Funnel, goal ring, next best action" },
  { key: "setup", label: "Finish setup", hint: "Hides itself once 5 of 5 are done" },
  { key: "attn", label: "Needs attention", hint: "Replies, failures, templates, wallet" },
  { key: "kpi", label: "Performance", hint: "Key numbers with trends" },
  { key: "vol", label: "Message volume", hint: "Sent, read and failed per day" },
  { key: "money", label: "Wallet, spend and billing", hint: "Balance, spend, plan and usage" },
  { key: "camp", label: "Campaign performance", hint: "Campaign table" },
  { key: "health", label: "Account health", hint: "Quality, limits, opt-outs" },
  { key: "people", label: "Team and templates", hint: "Reply queue, top templates" },
  { key: "leads", label: "Leads and pipeline", hint: "New, qualified, open, won" },
  { key: "best", label: "Best time to send", hint: "Reply-rate heatmap" },
  { key: "act", label: "Recent activity", hint: "Latest events" },
  { key: "learn", label: "Learn and free tools", hint: "Videos, tools and guides" },
];

export const KPI_LABELS = ["Messages sent", "Delivered", "Read", "Reply rate", "Cost per reply"];

export type GoalMetric = "revenue" | "leads" | "replies" | "deals" | "sent";
export type GoalPeriod = "week" | "month" | "quarter";

export interface DashPrefs {
  order: SectionKey[];
  hide: Partial<Record<SectionKey, boolean>>;
  cards: boolean[]; // KPI tiles, true = visible
  goalOn: boolean;
  goal: { m: GoalMetric; t: number; p: GoalPeriod };
}

export const GOAL_DEFAULTS: Record<GoalMetric, number> = {
  revenue: 120000, leads: 500, replies: 2500, deals: 120, sent: 30000,
};

export const ALL_KEYS = SECTIONS.map((s) => s.key);

export function defaultPrefs(): DashPrefs {
  return {
    order: [...ALL_KEYS],
    hide: {},
    cards: [true, true, true, true, true],
    goalOn: true,
    goal: { m: "revenue", t: GOAL_DEFAULTS.revenue, p: "month" },
  };
}

export const PRESETS: Record<string, { label: string; order: SectionKey[]; hide: SectionKey[] }> = {
  default: { label: "Default", order: [...ALL_KEYS], hide: [] },
  owner: {
    label: "Owner",
    order: ["flow", "kpi", "leads", "money", "camp", "attn", "health", "setup", "vol", "people", "best", "act", "learn"],
    hide: ["setup", "vol", "people", "best", "act", "learn"],
  },
  marketer: {
    label: "Marketer",
    order: ["flow", "kpi", "vol", "camp", "best", "money", "attn", "health", "people", "leads", "setup", "act", "learn"],
    hide: ["setup", "leads", "act", "learn"],
  },
  support: {
    label: "Support lead",
    order: ["attn", "people", "flow", "health", "act", "kpi", "vol", "money", "camp", "leads", "best", "setup", "learn"],
    hide: ["setup", "kpi", "vol", "money", "camp", "leads", "best", "learn"],
  },
};

const keyFor = (businessId: string | null | undefined) => `pc_dash_layout_v1:${businessId ?? "default"}`;

/** Accept only a well-formed saved object; anything else falls back to defaults. */
function sanitize(raw: unknown): DashPrefs {
  const d = defaultPrefs();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<DashPrefs>;
  const out = { ...d };
  if (Array.isArray(r.order) && r.order.length === ALL_KEYS.length && ALL_KEYS.every((k) => r.order!.includes(k))) {
    out.order = r.order as SectionKey[];
  }
  if (r.hide && typeof r.hide === "object") {
    for (const k of ALL_KEYS) if ((r.hide as Record<string, unknown>)[k] === true) out.hide[k] = true;
  }
  if (Array.isArray(r.cards) && r.cards.length === 5 && r.cards.some(Boolean)) out.cards = r.cards.map(Boolean);
  if (typeof r.goalOn === "boolean") out.goalOn = r.goalOn;
  if (r.goal && typeof r.goal === "object") {
    const g = r.goal as DashPrefs["goal"];
    if (g.m in GOAL_DEFAULTS && Number(g.t) > 0 && ["week", "month", "quarter"].includes(g.p)) {
      out.goal = { m: g.m, t: Number(g.t), p: g.p };
    }
  }
  return out;
}

function loadPrefs(businessId: string | null | undefined): DashPrefs {
  try {
    const raw = window.localStorage.getItem(keyFor(businessId));
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultPrefs();
  }
}

function savePrefs(businessId: string | null | undefined, p: DashPrefs) {
  try {
    window.localStorage.setItem(keyFor(businessId), JSON.stringify(p));
  } catch {
    /* private mode / quota: ignore, layout just won't persist */
  }
}

export function useDashboardPrefs(businessId: string | null | undefined) {
  // Start with defaults so server and first client render match (no hydration warning).
  const [prefs, setPrefs] = useState<DashPrefs>(defaultPrefs);
  const [ready, setReady] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const idRef = useRef(businessId);

  useEffect(() => {
    idRef.current = businessId;
  }, [businessId]);

  useEffect(() => {
    setPrefs(loadPrefs(businessId));
    setReady(true);
  }, [businessId]);

  const update = useCallback((fn: (p: DashPrefs) => DashPrefs) => {
    setPrefs((prev) => {
      const next = fn(prev);
      savePrefs(idRef.current, next);
      return next;
    });
    setSavedAt(Date.now());
  }, []);

  const reset = useCallback(() => update(() => defaultPrefs()), [update]);

  return { prefs, update, reset, ready, savedAt };
}
