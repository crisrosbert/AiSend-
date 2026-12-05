// src/v3/dashboard/dashboard-types.ts
//
// The ONE shape every Dashboard v3 section reads from.
//
//  - SAMPLE_DATA   : the demo numbers from the approved HTML prototype.
//  - `sample` flags: tell each section whether it is showing sample numbers.
//                    A section whose flag is true/"partial" shows a small
//                    "Sample data" chip so a customer is never misled.
//  - To go live for a section, fill its fields from real queries in
//    `dashboard-data.ts` and set its flag to false. Nothing else
//    in the UI needs to change.

export type SectionKey =
  | "flow" | "setup" | "attn" | "kpi" | "vol" | "money" | "camp"
  | "health" | "people" | "leads" | "best" | "act" | "learn";

export type SampleFlag = boolean | "partial";

export type Tone = "green" | "teal" | "blue" | "violet" | "amber" | "rose";

export interface FunnelData {
  sent: number; delivered: number; read: number; replied: number; leads: number; won: number;
}

export interface KpiTile {
  label: string; value: string; delta: string; deltaTone: "up" | "down"; tone: Tone; spark: number[];
}

export interface CampaignRow {
  id: string; name: string; template: string;
  sent: number; total: number;
  deliveredPct: number | null; readPct: number | null; repliesPct: number | null; clicksPct: number | null;
  cost: number | null;
  status: "Completed" | "Sending" | "Scheduled" | "Draft" | "Failed";
  statusNote?: string;
}

export interface DashboardV3Data {
  firstName: string;
  sample: Record<SectionKey, SampleFlag>;

  funnel: FunnelData;
  sources: { label: string; pct: number; color: string }[];
  /** Totals used by the goal ring (what has been achieved so far). */
  goalActuals: { revenue: number; leads: number; replies: number; deals: number; sent: number };
  wonDealsNote: string;
  ticker: { who: string; rest: string }[];
  nextAction: { title: string; detail: string; cta: string; href: string; segment: number; estReplies: number; estCost: number; costPerReply: number };

  setup: { done: number; steps: { title: string; sub: string; done: boolean; cta?: string; href?: string }[] };

  attention: {
    repliesPending: number; expiringSoon: number; hoursBars: { h: number; hot?: boolean }[];
    failed: number; failedCap: number; failedNotOnWa: number; failedPaused: number; failedOther: number;
    rejectedTemplates: { name: string; reason: string }[]; inReview: number;
    runwayDays: number; balance: number; perDay: number; plannedThisWeek: number; runsOutOn: string;
  };

  kpis: KpiTile[];
  volume: { day: string; sent: number; read: number; failed: number }[];

  wallet: { balance: number; toppedUp: string; daysLeft: number; spark: number[]; cats: { label: string; color: string; amount: number }[] };
  spend: {
    total: number; budget: number;
    rows: { label: string; color: string; amount: number; msgs: number | null; note?: string }[];
    avgDay: number; cpl: number; cpr: number;
  };
  billing: {
    plan: string; status: string; price: number; renews: string;
    usage: { label: string; used: number; max: number; warn?: boolean }[];
    payment: string; gst: string; lastInvoice: string; nextInvoice: string;
  };

  campaigns: CampaignRow[];

  health: { quality: string; qualityNote: string; limitUsed: number; limitMax: number | null; tier: string; resetsIn: string; optOut: number; block: number };

  queue: {
    waiting: { initials: string; name: string; preview: string; tag: string; tone: "a" | "r" | "g" }[];
    total: number; avgFirst: string; unassigned: number; resolved: number;
  };
  topTemplates: { name: string; meta: string; rate?: string; rejected?: string }[];

  leads: { newLeads: number; sourceNote: string; qualified: number; qualifiedPct: number; openValue: number; openCount: number; wonValue: number; wonCount: number };

  heat: number[][]; // 7 rows (Mon..Sun) x 12 cols (9am..8pm), values 0..1
  bestNote: string;

  activity: { text: string; when: string }[];
}

/** Deterministic heatmap used by the sample (same maths as the prototype). */
export function sampleHeat(): number[][] {
  const rows: number[][] = [];
  for (let di = 0; di < 7; di++) {
    const r: number[] = [];
    for (let hi = 0; hi < 12; hi++) {
      let v = 0.15 + Math.max(0, 1 - Math.abs(hi - 2) / 4) * (di < 5 ? 1 : 0.35) * (0.7 + 0.3 * Math.sin(di + hi));
      v = Math.min(v, 1);
      r.push(v);
    }
    rows.push(r);
  }
  return rows;
}

export const SAMPLE_DATA: DashboardV3Data = {
  firstName: "there",
  sample: {
    flow: true, setup: false, attn: true, kpi: true, vol: true, money: true, camp: true,
    health: true, people: true, leads: true, best: true, act: true, learn: false,
  },

  funnel: { sent: 24582, delivered: 24190, read: 18730, replied: 1842, leads: 412, won: 96 },
  sources: [
    { label: "Broadcasts", pct: 62, color: "#1FB866" },
    { label: "Click-to-WhatsApp ads", pct: 24, color: "#3AA0E0" },
    { label: "Website widget", pct: 14, color: "#E3A21A" },
  ],
  goalActuals: { revenue: 96000, leads: 412, replies: 1842, deals: 96, sent: 24582 },
  wonDealsNote: "96 deals won from these messages",
  ticker: [
    { who: "Ananya", rest: "replied to “December offers” · 2m ago" },
    { who: "Rahul", rest: "clicked “View plans” · 6m ago" },
    { who: "Priya", rest: "moved Clinic onboarding to Qualified · 11m ago" },
    { who: "Deepak", rest: "opted in via website form · 14m ago" },
  ],
  nextAction: {
    title: "Biggest leak: read → reply.", detail: "16,888 people read your messages but did not reply.",
    cta: "Create follow-up", href: "/broadcasts/new", segment: 3100, estReplies: 280, estCost: 2670, costPerReply: 9.5,
  },

  setup: {
    done: 3,
    steps: [
      { title: "Create workspace", sub: "WE3 Media", done: true },
      { title: "Connect WhatsApp", sub: "+91 98•••• 4210", done: true },
      { title: "Sync templates", sub: "18 approved", done: true },
      { title: "Import contacts", sub: "CSV or one at a time", done: false, cta: "Import now →", href: "/contacts" },
      { title: "Send first broadcast", sub: "Needs contacts first", done: false },
    ],
  },

  attention: {
    repliesPending: 12, expiringSoon: 2,
    hoursBars: [
      { h: 26 }, { h: 34 }, { h: 40 }, { h: 48 }, { h: 55 }, { h: 62 },
      { h: 70 }, { h: 78 }, { h: 84 }, { h: 92 }, { h: 30, hot: true }, { h: 16, hot: true },
    ],
    failed: 37, failedCap: 29, failedNotOnWa: 5, failedPaused: 2, failedOther: 1,
    rejectedTemplates: [
      { name: "feedback_q", reason: "Variable at the start of the message" },
      { name: "cart_drop_b", reason: "Promotional text in a Utility template" },
    ],
    inReview: 1,
    runwayDays: 9, balance: 24500, perDay: 2606, plannedThisWeek: 3900, runsOutOn: "13 Dec",
  },

  kpis: [
    { label: "Messages sent", value: "24,582", delta: "▲ 12.8%", deltaTone: "up", tone: "green", spark: [20, 26, 22, 30, 28, 36, 34] },
    { label: "Delivered", value: "98.4%", delta: "▲ 2.4 pts", deltaTone: "up", tone: "teal", spark: [96, 97, 97, 98, 98, 98, 98] },
    { label: "Read", value: "77.4%", delta: "▲ 8.1 pts", deltaTone: "up", tone: "blue", spark: [60, 64, 66, 70, 72, 75, 77] },
    { label: "Reply rate", value: "7.5%", delta: "▼ 0.6 pts", deltaTone: "down", tone: "violet", spark: [9, 8.6, 8, 8.2, 7.8, 7.6, 7.5] },
    { label: "Cost per reply", value: "₹9.90", delta: "▼ ₹1.20 (better)", deltaTone: "up", tone: "amber", spark: [12, 11.6, 11, 10.8, 10.4, 10.1, 9.9] },
  ],
  volume: [
    { day: "Mon", sent: 3200, read: 2300, failed: 40 }, { day: "Tue", sent: 3900, read: 2900, failed: 52 },
    { day: "Wed", sent: 3500, read: 2700, failed: 38 }, { day: "Thu", sent: 4600, read: 3500, failed: 61 },
    { day: "Fri", sent: 4300, read: 3300, failed: 55 }, { day: "Sat", sent: 6200, read: 4800, failed: 80 },
    { day: "Sun", sent: 2900, read: 2100, failed: 24 },
  ],

  wallet: {
    balance: 24500, toppedUp: "+₹10,000 topped up yesterday", daysLeft: 9,
    spark: [8, 10, 12, 15, 14, 18, 20, 23, 25, 28, 10, 13, 17, 21, 24],
    cats: [
      { label: "Marketing", color: "var(--brand)", amount: 14820 },
      { label: "Utility", color: "var(--blue)", amount: 2310 },
      { label: "Authentication", color: "var(--violet)", amount: 1110 },
    ],
  },
  spend: {
    total: 18240, budget: 30000,
    rows: [
      { label: "Marketing", color: "var(--brand)", amount: 14820, msgs: 17230 },
      { label: "Utility", color: "var(--blue)", amount: 2310, msgs: 6400 },
      { label: "Authentication", color: "var(--violet)", amount: 1110, msgs: 952 },
      { label: "Service (replies within 24h)", color: "var(--ink-4)", amount: 0, msgs: null, note: "free" },
    ],
    avgDay: 2606, cpl: 44.3, cpr: 9.9,
  },
  billing: {
    plan: "Starter plan", status: "Active", price: 500, renews: "21 Dec 2026",
    usage: [
      { label: "Contacts", used: 3142, max: 5000 },
      { label: "Broadcasts this month", used: 12, max: 50 },
      { label: "Team seats", used: 2, max: 3, warn: true },
    ],
    payment: "Razorpay · UPI / Card", gst: "09ABCDE1234F1Z5", lastInvoice: "INV-2611 · ₹500", nextInvoice: "₹500 on 21 Dec",
  },

  campaigns: [
    { id: "s1", name: "December offers", template: "dec_offer_v2", sent: 8240, total: 8240, deliveredPct: 98.9, readPct: 71.3, repliesPct: 9.1, clicksPct: 14.2, cost: 7086, status: "Completed" },
    { id: "s2", name: "Weekend promotion", template: "weekend_sale", sent: 2310, total: 4820, deliveredPct: 97.8, readPct: 62, repliesPct: 4.4, clicksPct: 6, cost: 1987, status: "Sending" },
    { id: "s3", name: "Welcome sequence", template: "welcome_01", sent: 2150, total: 2150, deliveredPct: 99.1, readPct: 84, repliesPct: 18.7, clicksPct: 22.5, cost: 1849, status: "Completed" },
    { id: "s4", name: "Cart reminder", template: "cart_drop", sent: 0, total: 0, deliveredPct: null, readPct: null, repliesPct: null, clicksPct: null, cost: null, status: "Scheduled", statusNote: "Scheduled · Sat 10:00" },
  ],

  health: { quality: "High", qualityNote: "Stable for 21 days", limitUsed: 640, limitMax: 1000, tier: "Tier 1", resetsIn: "14h 20m", optOut: 0.8, block: 0.3 },

  queue: {
    waiting: [
      { initials: "AS", name: "Ananya Sharma", preview: "What is the price for the 3-month plan?", tag: "3h 12m left", tone: "a" },
      { initials: "RM", name: "Rahul Mehta", preview: "Can you send the brochure again", tag: "9h 40m left", tone: "a" },
      { initials: "KV", name: "Karan Verma", preview: "Reply window closed. Send a template", tag: "Expired", tone: "r" },
      { initials: "+9", name: "9 more chats", preview: "All within the 24h window", tag: "View all", tone: "g" },
    ],
    total: 12, avgFirst: "6m 40s", unassigned: 3, resolved: 41,
  },
  topTemplates: [
    { name: "welcome_01", meta: "Utility · 2,150 sent", rate: "18.7%" },
    { name: "dec_offer_v2", meta: "Marketing · 8,240 sent", rate: "9.1%" },
    { name: "cart_drop", meta: "Marketing · 1,120 sent", rate: "6.3%" },
    { name: "feedback_q", meta: "Rejected: variables not allowed at start", rejected: "Rejected" },
  ],

  leads: { newLeads: 412, sourceNote: "from ads 188 · WhatsApp 141 · website 83", qualified: 168, qualifiedPct: 40.8, openValue: 482000, openCount: 23, wonValue: 96000, wonCount: 6 },

  heat: sampleHeat(),
  bestNote: "weekdays, 10 AM to 12 PM",

  activity: [
    { text: "“December offers” completed. 8,240 sent", when: "2 minutes ago" },
    { text: "Template feedback_q rejected by Meta", when: "28 minutes ago" },
    { text: "Ananya Sharma moved to Qualified", when: "45 minutes ago" },
    { text: "Wallet topped up ₹10,000", when: "Yesterday, 6:12 PM" },
  ],
};

// ── formatting helpers shared by sections ──────────────────────────────────
export const inr = (n: number) => n.toLocaleString("en-IN");
export const rupee = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const pct1 = (n: number) => `${n.toFixed(1)}%`;
