"use client";

// src/v3/dashboard/dashboard.tsx
//
// PerfChat Dashboard v3 (approved HTML prototype, ported).
//   page.tsx  ->  <DashboardV3 />  ->  sections in the order the user chose (Customize panel)
//
// Data:     dashboard-data.ts        (real where available, flagged sample elsewhere)
// Layout:   prefs.ts                   (order, visibility, KPI cards, goal; localStorage)
// Styles:   dashboard.css              (everything scoped under .dv3)

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { ReferralConsumer } from "@/components/dashboard/referral-capture";
import { CreditsPurchaseModal } from "@/components/billing/credits-purchase-modal";
import "./dashboard.css";

import type { SectionKey } from "./dashboard-types";
import { useDashboardV3Data } from "./dashboard-data";
import { useDashboardPrefs } from "./prefs";
import { goalInfo } from "./goal";
import { CustomizePanel } from "./customize-panel";
import { FunnelHero } from "./funnel-hero";
import { Briefing, buildBriefingTasks, countOpen } from "./briefing";
import {
  ActivitySection, AttentionSection, BestTimeSection, CampaignsSection, HealthSection, KpiSection,
  LearnSection, LeadsSection, MoneySection, PeopleSection, SetupSection, VolumeSection,
} from "./sections";

// Tab-bar entries. `id` is the element id inside the section (see sections.tsx).
const TABS: { key: SectionKey; id: string; label: string }[] = [
  { key: "flow", id: "flow", label: "Message flow" },
  { key: "kpi", id: "results", label: "Results" },
  { key: "money", id: "money", label: "Money" },
  { key: "camp", id: "campaigns", label: "Campaigns" },
  { key: "people", id: "people", label: "People" },
  { key: "health", id: "health", label: "Account health" },
  { key: "learn", id: "learn", label: "Learn" },
];

function greetingFor(h: number) {
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardV3() {
  const { data, businessId, setBalance, orgBalance } = useDashboardV3Data();
  const { prefs, update, reset, savedAt } = useDashboardPrefs(businessId);

  const [panelOpen, setPanelOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [now, setNow] = useState<{ greet: string; date: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  // greeting/date are computed after mount so server and client HTML match
  useEffect(() => {
    const d = new Date();
    setNow({
      greet: greetingFor(d.getHours()),
      date: new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(d),
    });
  }, []);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const tasks = useMemo(() => buildBriefingTasks(data), [data]);
  const openTasks = countOpen(tasks, doneIds);
  const goal = goalInfo(prefs, data);

  // visible tabs follow the user's section order
  const tabs = useMemo(
    () => prefs.order.map((k) => TABS.find((t) => t.key === k)).filter((t): t is (typeof TABS)[number] => !!t && !prefs.hide[t.key]),
    [prefs.order, prefs.hide],
  );

  // highlight the tab of the section in view
  useEffect(() => {
    const els = tabs.map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) setActiveId(e.target.id); }),
      { rootMargin: "-120px 0px -65% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [tabs]);

  const renderSection = (k: SectionKey) => {
    switch (k) {
      case "flow":
        return <FunnelHero data={data} goal={goal} goalMetric={prefs.goal.m} onSetGoal={() => setPanelOpen(true)} />;
      case "setup": return <SetupSection data={data} />;
      case "attn": return <AttentionSection data={data} />;
      case "kpi": return <KpiSection data={data} cards={prefs.cards} />;
      case "vol": return <VolumeSection data={data} />;
      case "money": return <MoneySection data={data} onTopUp={() => setTopUpOpen(true)} />;
      case "camp": return <CampaignsSection data={data} />;
      case "health": return <HealthSection data={data} />;
      case "people": return <PeopleSection data={data} />;
      case "leads": return <LeadsSection data={data} />;
      case "best": return <BestTimeSection data={data} />;
      case "act": return <ActivitySection data={data} />;
      case "learn": return <LearnSection toast={toast} />;
    }
  };

  return (
    <div className="dv3 mx-auto w-full max-w-[1500px] px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <ReferralConsumer />

      <div className="pagehead">
        <div>
          <h1>{now ? `${now.greet}, ${data.firstName}` : `Hello, ${data.firstName}`}</h1>
          <p>{now ? `${now.date} · ` : ""}here is what needs you today, and how your last 7 days went.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn" id="czOpen" aria-haspopup="dialog" aria-controls="cz" onClick={() => setPanelOpen(true)}>
            <SlidersHorizontal className="ico" aria-hidden />Customize
          </button>
          <Link className="btn primary" href="/broadcasts/new">New broadcast</Link>
        </div>
      </div>

      <nav className="anchors" id="anchors" aria-label="Sections">
        <button type="button" className="tabbtn" aria-expanded={briefOpen} aria-controls="briefing" onClick={() => setBriefOpen((o) => !o)}>
          Briefing{openTasks > 0 ? <span className="nb" aria-label={`${openTasks} open tasks`}>{openTasks}</span> : null}
        </button>
        {tabs.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={activeId === t.id ? "on" : undefined}>{t.label}</a>
        ))}
      </nav>

      <Briefing
        data={data}
        tasks={tasks}
        doneIds={doneIds}
        onDone={(id) => setDoneIds((s) => new Set(s).add(id))}
        collapsed={!briefOpen}
        toast={toast}
      />

      {prefs.order.map((k) => (
        <div key={k} className="dsec" data-k={k} hidden={!!prefs.hide[k]}>
          {renderSection(k)}
        </div>
      ))}

      <CustomizePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        prefs={prefs}
        update={update}
        reset={() => { reset(); toast("Dashboard reset to default"); }}
        savedAt={savedAt}
        data={data}
      />

      <CreditsPurchaseModal
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        currentBalance={orgBalance}
        onSuccess={(b: number) => setBalance(b)}
      />

      {toastMsg ? <div className="toast" role="status">{toastMsg}</div> : null}
    </div>
  );
}

export default DashboardV3;
