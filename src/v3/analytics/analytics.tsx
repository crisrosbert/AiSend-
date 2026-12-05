"use client";

// src/v3/analytics/analytics.tsx — Analytics page, v3 look (design/perfchat-ui-v3/analytics.html).
// Data is the SAME as the old page: GET /api/analytics?from=&to= → days, totals, broadcasts.
// Nothing is invented. The prototype's "Where replies come from", "Team performance" and
// "Template performance" are NOT here because the API has no data for them yet.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TrendingUp, Clock, Users, Inbox, Loader2, AlertCircle, MessageCircle } from "lucide-react";
import { PageHead } from "@/components/ui/page-head";
import "@/v3/shared/shared-v3.css";
import "./analytics.css";

interface DayPoint { date: string; user: number; bot: number; business: number; closed: number; intervened: number }
interface Analytics {
  from: string; to: string; days: DayPoint[];
  totals: {
    user: number; bot: number; business: number; closed: number; intervened: number;
    conversations: number; deflected: number; deflectionRate: number | null;
    leads: number; medianResponseSeconds: number | null;
  };
  broadcasts: { sent: number; delivered: number; read: number; replied: number; failed: number };
}

const PRESETS = [7, 30, 90] as const;
const isoDaysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);
const n0 = (n: number) => n.toLocaleString("en-IN");
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
function formatDuration(s: number | null) {
  if (s === null) return "—";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return r === 0 ? `${m}m` : `${m}m ${r}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** Counts a number up from 0 once (skipped when the user prefers reduced motion). */
function useCountUp(target: number, dep: unknown) {
  const [v, setV] = useState(target);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    const t0 = performance.now();
    let raf = 0;
    const f = (t: number) => {
      const p = Math.min((t - t0) / 900, 1);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [target, dep]);
  return v;
}
const Count = ({ n, dep, suffix = "" }: { n: number; dep: unknown; suffix?: string }) => (
  <>{n0(Math.round(useCountUp(n, dep)))}{suffix}</>
);

type MetricKey = "user" | "bot" | "business";
const METRICS: { key: MetricKey; label: string; title: string; color: string; unit: string }[] = [
  { key: "user", label: "Customers", title: "Customer messages over time", color: "var(--amber)", unit: "customer messages" },
  { key: "bot", label: "Chatbot", title: "Chatbot messages over time", color: "var(--brand)", unit: "chatbot messages" },
  { key: "business", label: "Team", title: "Team messages over time", color: "var(--blue)", unit: "team messages" },
];

export function AnalyticsV3() {
  const [from, setFrom] = useState(() => isoDaysAgo(6));
  const [to, setTo] = useState(today);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<MetricKey>("user");
  const [tip, setTip] = useState<{ i: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/analytics?from=${from}&to=${to}`);
      const json = await res.json();
      if (!res.ok) { setError(json.error || "Could not load analytics."); return; }
      setData(json);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [from, to]);
  useEffect(() => { void load(); }, [load]);

  const preset = useMemo(
    () => PRESETS.find((d) => from === isoDaysAgo(d - 1) && to === today()) ?? 0,
    [from, to],
  );

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Analytics"
        subtitle={`${from} → ${to} · how much your agent handled, and what it produced`}
        actions={
          <div className="an3-range">
            <select
              className="v3-select" aria-label="Date range" value={preset}
              onChange={(e) => { const d = Number(e.target.value); if (d) { setFrom(isoDaysAgo(d - 1)); setTo(today()); } }}
            >
              {preset === 0 && <option value={0}>Custom range</option>}
              {PRESETS.map((d) => <option key={d} value={d}>Last {d} days</option>)}
            </select>
            <input type="date" className="an3-date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <input type="date" className="an3-date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </div>
        }
      />

      {error && <div className="an3-err"><AlertCircle size={15} /> {error}</div>}
      {loading && !data && <div className="an3-empty"><Loader2 size={20} className="animate-spin" style={{ display: "inline" }} /> Loading…</div>}
      {data && <Body data={data} metric={metric} setMetric={setMetric} tip={tip} setTip={setTip} />}
    </div>
  );
}

function Body({ data, metric, setMetric, tip, setTip }: {
  data: Analytics; metric: MetricKey; setMetric: (m: MetricKey) => void;
  tip: { i: number } | null; setTip: (t: { i: number } | null) => void;
}) {
  const t = data.totals;
  const dep = `${data.from}${data.to}`;
  const m = METRICS.find((x) => x.key === metric)!;
  const series = data.days.map((d) => d[metric]);
  const rate = t.deflectionRate;

  // ── insights, all computed from the numbers on this page ──
  const ins: { tone: "up" | "warn" | "bad"; icon: string; title: string; text: string }[] = [];
  if (t.conversations === 0) {
    ins.push({ tone: "warn", icon: "!", title: "No conversations in this range", text: "Pick a wider range or check that your WhatsApp number is connected." });
  } else {
    if (rate !== null) ins.push(rate >= 60
      ? { tone: "up", icon: "↑", title: `AI handled ${rate}% on its own`, text: "Most chats did not need a person. Good." }
      : { tone: "warn", icon: "!", title: `Only ${rate}% handled by AI`, text: "Add FAQs to the agent's knowledge so fewer chats need a person." });
    if (t.medianResponseSeconds !== null) ins.push(t.medianResponseSeconds > 300
      ? { tone: "warn", icon: "!", title: "Replies are slow", text: `Median reply is ${formatDuration(t.medianResponseSeconds)}. Turn the AI agent on for first replies.` }
      : { tone: "up", icon: "↑", title: "Customers get fast replies", text: `Median reply is ${formatDuration(t.medianResponseSeconds)}.` });
  }
  if (data.broadcasts.failed > 0) ins.push({ tone: "bad", icon: "×", title: `${n0(data.broadcasts.failed)} campaign messages failed`, text: "Usually an invalid number or an expired 24-hour window." });

  return (
    <>
      <div className="an3-kpis">
        {[
          [<MessageCircle key="a" size={14} />, "Conversations", n0(t.conversations), "In this range"],
          [<Clock key="b" size={14} />, "Median reply time", formatDuration(t.medianResponseSeconds), "Customer message → first reply"],
          [<Inbox key="c" size={14} />, "Website leads", n0(t.leads), "Captured in this range"],
          [<Users key="d" size={14} />, "Human interventions", n0(t.intervened), `${n0(t.closed)} conversations closed`],
        ].map(([icon, k, v, f], i) => (
          <div key={String(k)} className="an3-kpi an3-rise" style={{ ["--d" as string]: i }}>
            <div className="k">{icon}{k}</div>
            <div className="v">{v}</div>
            <div className="f">{f}</div>
          </div>
        ))}
        <div className="an3-hl an3-rise" style={{ ["--d" as string]: 4 }}>
          <span className="pill"><TrendingUp size={13} /> Handled by AI</span>
          <div className="v">{rate === null ? "—" : <Count n={rate} dep={dep} suffix="%" />}</div>
          <div className="k">{t.conversations === 0 ? "No conversations yet" : `${n0(t.deflected)} of ${n0(t.conversations)} conversations, no human needed`}</div>
        </div>
      </div>

      <section className="an3-card an3-rise" style={{ ["--d" as string]: 5 }}>
        <div className="an3-hd">
          <h2>{m.title}</h2>
          <div className="an3-seg" role="group" aria-label="Metric">
            {METRICS.map((x) => (
              <button key={x.key} type="button" className={x.key === metric ? "on" : ""} onClick={() => setMetric(x.key)}>{x.label}</button>
            ))}
          </div>
        </div>
        <div className="an3-bd">
          <LineChart key={`${dep}${metric}`} days={data.days} series={series} color={m.color} unit={m.unit} tip={tip} setTip={setTip} />
        </div>
      </section>

      <div className="an3-cards">
        <Mini d={6} title="Customer messages" sub="Messages customers sent" total={t.user} series={data.days.map((d) => d.user)} dep={dep} />
        <Mini d={7} title="Chatbot messages" sub="Replies the AI sent" total={t.bot} series={data.days.map((d) => d.bot)} dep={dep} />
        <Mini d={8} title="Closed chats" sub="Conversations finished" total={t.closed} series={data.days.map((d) => d.closed)} dep={dep}
          chip={`${n0(t.intervened)} needed a person`} warn={t.intervened > 0} />
        <div className="an3-box an3-rise" style={{ ["--d" as string]: 9 }}>
          <h3>What to do next</h3>
          {ins.length === 0 ? <div className="sub">Nothing to fix right now.</div> : ins.map((i) => (
            <div className="an3-ins" key={i.title}><i className={i.tone}>{i.icon}</i><div><b>{i.title}</b><small>{i.text}</small></div></div>
          ))}
        </div>
      </div>

      {data.broadcasts.sent > 0 && (
        <section className="an3-card an3-rise" style={{ ["--d" as string]: 10 }}>
          <div className="an3-hd"><h2>Campaign delivery</h2><span className="sub">campaigns started in this range</span></div>
          <div className="an3-bd"><Funnel b={data.broadcasts} /></div>
        </section>
      )}
    </>
  );
}

function Mini({ d, title, sub, total, series, dep, chip, warn }: {
  d: number; title: string; sub: string; total: number; series: number[]; dep: string; chip?: string; warn?: boolean;
}) {
  // up to 16 columns of dots; each column's height follows the data
  const k = Math.min(16, Math.max(series.length, 1));
  const cols = Array.from({ length: k }, (_, i) => series[Math.floor((i * series.length) / k)] ?? 0);
  const mx = Math.max(...cols, 1);
  return (
    <div className="an3-box an3-rise" style={{ ["--d" as string]: d }}>
      <h3>{title}</h3>
      <div className="sub">{sub}</div>
      <div className="an3-big"><Count n={total} dep={dep} /></div>
      <div className="an3-dots" key={dep}>
        {cols.map((v, c) => (
          <div key={c}>
            {Array.from({ length: v === 0 ? 1 : Math.max(1, Math.round((v / mx) * 7)) }, (_, r) => (
              <i key={r} style={{ ["--c" as string]: c, ["--r" as string]: r, opacity: v === 0 ? 0.25 : undefined }} />
            ))}
          </div>
        ))}
      </div>
      {chip && <span className={`an3-chip${warn ? " warn" : ""}`}>{chip}</span>}
    </div>
  );
}

const W = 1000, H = 250;
function LineChart({ days, series, color, unit, tip, setTip }: {
  days: DayPoint[]; series: number[]; color: string; unit: string;
  tip: { i: number } | null; setTip: (t: { i: number } | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  if (days.length === 0) return <p className="an3-empty">Nothing in this range.</p>;
  const mx = Math.max(...series, 1) * 1.15;
  const X = (i: number) => (series.length <= 1 ? W / 2 : (i * W) / (series.length - 1));
  const Y = (v: number) => H - 8 - (v / mx) * (H - 24);
  let p = `M${X(0)} ${Y(series[0])}`;
  for (let i = 1; i < series.length; i++) {
    const cx = (X(i - 1) + X(i)) / 2;
    p += ` C${cx} ${Y(series[i - 1])} ${cx} ${Y(series[i])} ${X(i)} ${Y(series[i])}`;
  }
  // thin vertical lines behind the curve, like a sound wave
  const N = 150;
  const bars = Array.from({ length: N }, (_, k) => {
    const x = (k * W) / (N - 1);
    const pos = (x / W) * Math.max(series.length - 1, 1);
    const i = Math.min(Math.floor(pos), Math.max(series.length - 2, 0));
    const f = pos - i;
    const v = series.length > 1 ? series[i] + (series[i + 1] - series[i]) * f : series[0];
    const y = Y(v), a = 10 + 34 * Math.abs(Math.sin(k * 1.9) * Math.cos(k * 0.37));
    return { x, y1: y - a, y2: y + a };
  });
  const hot = tip ? X(tip.i) : -1;
  const step = W / Math.max(series.length - 1, 1);
  const labels = days.length <= 10 ? days.map((d) => shortDate(d.date)) : [shortDate(days[0].date), shortDate(days[Math.floor(days.length / 2)].date), shortDate(days[days.length - 1].date)];

  return (
    <div className="an3-wrap" ref={box}>
      {tip && (() => {
        const r = box.current?.querySelector("svg")?.getBoundingClientRect();
        const wr = box.current?.getBoundingClientRect();
        if (!r || !wr) return null;
        return (
          <div className="an3-tip" style={{ opacity: 1, left: r.left - wr.left + (X(tip.i) / W) * r.width, top: r.top - wr.top + (Y(series[tip.i]) / H) * r.height }}>
            {shortDate(days[tip.i].date)} · {n0(series[tip.i])} {unit}
          </div>
        );
      })()}
      <svg className="an3-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
        aria-label={`Daily chart from ${days[0].date} to ${days[days.length - 1].date}`} onMouseLeave={() => setTip(null)}>
        <defs>
          <linearGradient id="an3G" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".22" /><stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} className="gl" x1={0} x2={W} y1={H * f} y2={H * f} />)}
        {bars.map((b, i) => (
          <line key={i} className={`bc${Math.abs(b.x - hot) < W * 0.022 ? " hot" : ""}`} x1={b.x} x2={b.x} y1={b.y1} y2={b.y2}
            style={Math.abs(b.x - hot) < W * 0.022 ? { stroke: color } : undefined} />
        ))}
        <path d={`${p} L${W} ${H} L0 ${H} Z`} fill="url(#an3G)" />
        <path className="ln" d={p} stroke={color} />
        {tip && (
          <g className="mk" style={{ opacity: 1 }}>
            <line className="guide" x1={X(tip.i)} x2={X(tip.i)} y1={0} y2={H} />
            <circle className="dot" cx={X(tip.i)} cy={Y(series[tip.i])} r={4} fill={color} />
          </g>
        )}
        {series.map((_, i) => (
          <rect key={i} className="hit" x={X(i) - step / 2} y={0} width={step} height={H} onMouseEnter={() => setTip({ i })} />
        ))}
      </svg>
      <div className="an3-ax">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
    </div>
  );
}

function Funnel({ b }: { b: Analytics["broadcasts"] }) {
  const steps = [
    { label: "Sent", value: b.sent, color: "var(--blue)" },
    { label: "Delivered", value: b.delivered, color: "var(--brand)" },
    { label: "Read", value: b.read, color: "var(--amber)" },
    { label: "Replied", value: b.replied, color: "var(--rose)" },
  ];
  const base = steps[0].value || 1;
  return (
    <div>
      {steps.map((s, i) => {
        const pct = Math.round((s.value / base) * 100);
        const prev = i ? steps[i - 1].value : 0;
        const lost = i && prev ? `${Math.round((1 - s.value / prev) * 100)}% lost` : "";
        return (
          <div className="an3-item" key={s.label}>
            <span>{s.label}</span>
            <div className="an3-bar"><i style={{ width: `${Math.max(pct, 1.5)}%`, background: s.color }} /></div>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{n0(s.value)} <span style={{ color: "var(--ink-3)", fontWeight: 500 }}>{pct}%</span></b>
            <span className="drop">{lost}</span>
          </div>
        );
      })}
      {b.failed > 0 && <p className="an3-fail"><AlertCircle size={12} /> {n0(b.failed)} failed to send, usually an invalid number or an expired 24-hour window.</p>}
    </div>
  );
}
