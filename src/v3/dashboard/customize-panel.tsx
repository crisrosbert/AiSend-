"use client";

// src/v3/dashboard/customize-panel.tsx
// Right-hand "Customize dashboard" drawer. Changes apply instantly (autosave via prefs hook).

import { useEffect, useRef, useState } from "react";
import type { DashboardV3Data, SectionKey } from "./dashboard-types";
import {
  GOAL_DEFAULTS, KPI_LABELS, PRESETS, SECTIONS,
  type DashPrefs, type GoalMetric, type GoalPeriod,
} from "./prefs";
import { GOAL_META, fmtGoal, goalInfo } from "./goal";

interface Props {
  open: boolean;
  onClose: () => void;
  prefs: DashPrefs;
  update: (fn: (p: DashPrefs) => DashPrefs) => void;
  reset: () => void;
  savedAt: number;
  data: DashboardV3Data;
}

export function CustomizePanel({ open, onClose, prefs, update, reset, savedAt, data }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);
  const [dragKey, setDragKey] = useState<SectionKey | null>(null);
  const [overKey, setOverKey] = useState<SectionKey | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [focusMove, setFocusMove] = useState<{ key: SectionKey; dir: number } | null>(null);

  // focus handling + Esc + Tab trap
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const t = window.setTimeout(() => closeRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab" || !panelRef.current) return;
      const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>("button,input,select,[tabindex]"))
        .filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      (openerRef.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);

  // "Saved" flash
  useEffect(() => {
    if (!savedAt) return;
    setSavedFlash(true);
    const t = window.setTimeout(() => setSavedFlash(false), 1400);
    return () => window.clearTimeout(t);
  }, [savedAt]);

  // keep keyboard focus on the arrow button that was pressed after the list re-renders
  useEffect(() => {
    if (!focusMove || !panelRef.current) return;
    const li = panelRef.current.querySelector(`[data-k="${focusMove.key}"]`);
    const b = (li?.querySelector(`[data-mv="${focusMove.dir}"]:not(:disabled)`) ||
      li?.querySelector(".cz-i:not(:disabled)")) as HTMLElement | null;
    b?.focus();
    setFocusMove(null);
  }, [focusMove, prefs.order]);

  const move = (key: SectionKey, dir: number) => {
    update((p) => {
      const o = [...p.order];
      const i = o.indexOf(key), j = i + dir;
      if (j < 0 || j >= o.length) return p;
      o.splice(i, 1); o.splice(j, 0, key);
      return { ...p, order: o };
    });
    setFocusMove({ key, dir });
  };

  const drop = (to: SectionKey) => {
    if (!dragKey || dragKey === to) return;
    update((p) => {
      const o = p.order.filter((k) => k !== dragKey);
      o.splice(o.indexOf(to), 0, dragKey);
      return { ...p, order: o };
    });
  };

  const info = goalInfo(prefs, data);
  const meta = (k: SectionKey) => SECTIONS.find((s) => s.key === k)!;

  return (
    <>
      <div className={`cz-scrim${open ? " open" : ""}`} onClick={onClose} />
      <aside
        ref={panelRef}
        className={`cz${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="czTitle"
        // `inert` keeps the closed drawer out of the tab order and screen readers
        inert={!open}
      >
        <div className="cz-hd">
          <div>
            <h2 id="czTitle">Customize dashboard</h2>
            <p>Show what matters to you. Changes apply instantly and are saved.</p>
          </div>
          <button ref={closeRef} type="button" className="cz-x" onClick={onClose} aria-label="Close panel">✕</button>
        </div>

        <div className="cz-bd">
          <h3>Start from a layout</h3>
          <div className="cz-pre">
            {Object.entries(PRESETS).map(([id, p]) => (
              <button
                key={id}
                type="button"
                onClick={() => update((prev) => ({ ...prev, order: [...p.order], hide: Object.fromEntries(p.hide.map((k) => [k, true])) }))}
              >
                {p.label}
              </button>
            ))}
          </div>

          <h3>Sections · drag or use arrows</h3>
          <ul className="cz-list">
            {prefs.order.map((k, i) => {
              const s = meta(k);
              const vis = !prefs.hide[k];
              return (
                <li
                  key={k}
                  data-k={k}
                  className={`cz-r${vis ? "" : " hid"}${dragKey === k ? " drag" : ""}${overKey === k && dragKey !== k ? " over" : ""}`}
                  draggable
                  onDragStart={(e) => { setDragKey(k); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", k); } catch { /* ignore */ } }}
                  onDragEnd={() => { setDragKey(null); setOverKey(null); }}
                  onDragOver={(e) => { if (dragKey) { e.preventDefault(); setOverKey(k); } }}
                  onDrop={(e) => { e.preventDefault(); drop(k); setDragKey(null); setOverKey(null); }}
                >
                  <span className="cz-h" aria-hidden="true">⋮⋮</span>
                  <div className="cz-t"><b>{s.label}</b><small>{s.hint}</small></div>
                  <div className="cz-m">
                    <button type="button" className="cz-i" data-mv="-1" aria-label={`Move ${s.label} up`} disabled={i === 0} onClick={() => move(k, -1)}>↑</button>
                    <button type="button" className="cz-i" data-mv="1" aria-label={`Move ${s.label} down`} disabled={i === prefs.order.length - 1} onClick={() => move(k, 1)}>↓</button>
                  </div>
                  <label className="cz-sw">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={vis}
                      aria-label={`Show ${s.label}`}
                      onChange={(e) => update((p) => {
                        const hide = { ...p.hide };
                        if (e.target.checked) delete hide[k]; else hide[k] = true;
                        return { ...p, hide };
                      })}
                    />
                    <i />
                  </label>
                </li>
              );
            })}
          </ul>

          <h3>Performance cards</h3>
          <div className="cz-cards">
            {KPI_LABELS.map((label, i) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={prefs.cards[i]}
                  onChange={(e) => update((p) => {
                    const cards = [...p.cards];
                    if (!e.target.checked && cards.filter(Boolean).length <= 1) return p; // keep at least one
                    cards[i] = e.target.checked;
                    return { ...p, cards };
                  })}
                />
                {label}
              </label>
            ))}
          </div>

          <h3>Goal on the funnel ring</h3>
          <div className="cz-goal">
            <div className="row">
              <b style={{ fontSize: 13 }}>Show a goal</b>
              <label className="cz-sw">
                <input type="checkbox" role="switch" checked={prefs.goalOn} aria-label="Show a goal"
                  onChange={(e) => update((p) => ({ ...p, goalOn: e.target.checked }))} />
                <i />
              </label>
            </div>
            <div className="f" style={{ opacity: prefs.goalOn ? 1 : 0.45 }}>
              <label className="fl full">
                What to measure
                <select
                  value={prefs.goal.m}
                  disabled={!prefs.goalOn}
                  onChange={(e) => {
                    const m = e.target.value as GoalMetric;
                    update((p) => ({ ...p, goal: { ...p.goal, m, t: GOAL_DEFAULTS[m] } }));
                  }}
                >
                  {(Object.keys(GOAL_META) as GoalMetric[]).map((m) => (
                    <option key={m} value={m}>{GOAL_META[m].select}</option>
                  ))}
                </select>
              </label>
              <label className="fl">
                Target
                <input
                  type="number" min={1} step={1} inputMode="numeric"
                  value={prefs.goal.t}
                  disabled={!prefs.goalOn}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) update((p) => ({ ...p, goal: { ...p.goal, t: v } }));
                  }}
                />
              </label>
              <label className="fl">
                Period
                <select
                  value={prefs.goal.p}
                  disabled={!prefs.goalOn}
                  onChange={(e) => update((p) => ({ ...p, goal: { ...p.goal, p: e.target.value as GoalPeriod } }))}
                >
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                  <option value="quarter">This quarter</option>
                </select>
              </label>
            </div>
            <div className="cz-prev" aria-live="polite">
              {info ? (
                <>
                  <b>{fmtGoal(info.metric, info.achieved)}</b> of {fmtGoal(info.metric, info.target)} · <b>{Math.round(info.pct * 100)}%</b> ·{" "}
                  {info.left ? `${fmtGoal(info.metric, info.left)} to go` : "goal reached"}
                  <div className="cz-bar"><i style={{ width: `${Math.min(Math.round(info.pct * 100), 100)}%` }} /></div>
                </>
              ) : (
                "No goal is shown. The ring will ask you to set one."
              )}
            </div>
          </div>
        </div>

        <div className="cz-ft">
          <button className="btn ghost sm" type="button" onClick={reset}>Reset to default</button>
          <span className={`cz-saved${savedFlash ? " on" : ""}`} role="status">Saved</span>
          <button className="btn primary sm" type="button" onClick={onClose}>Done</button>
        </div>
      </aside>
    </>
  );
}
