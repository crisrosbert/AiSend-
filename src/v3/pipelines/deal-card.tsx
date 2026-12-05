"use client";

// src/v3/pipelines/deal-card.tsx — one deal on the board (v3 look).
import type { Deal, PipelineStage } from "@/types";
import { Calendar } from "lucide-react";

export function formatMoney(value: number, currency?: string) {
  const cur = currency || "USD";
  return new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(Number(value || 0));
}
const formatDate = (s: string) =>
  new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const initial = (name?: string | null, fallback?: string | null) =>
  ((name || fallback || "?").trim().charAt(0) || "?").toUpperCase();
const tone6 = (id: string) => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1);

export function DealCard({ deal, stage, onEdit, isOverlay }: {
  deal: Deal; stage: PipelineStage | null; onEdit: (deal: Deal) => void; isOverlay?: boolean;
}) {
  const contact = deal.contact?.name || deal.contact?.phone || "No contact";
  const assignee = deal.assignee?.full_name || null;
  return (
    <button
      type="button"
      className={`pl3-item${isOverlay ? " ov" : ""}`}
      onClick={(e) => {
        // a non-drag tap still fires onClick (the board needs 5px of movement to start a drag)
        if (isOverlay) return;
        e.stopPropagation();
        onEdit(deal);
      }}
    >
      <span className="bar" aria-hidden style={{ background: stage?.color ?? "var(--ink-4)" }} />
      <div className="top">
        <b>{deal.title}</b>
        {deal.status === "won" && <span className="v3-chip ok">Won</span>}
        {deal.status === "lost" && <span className="v3-chip bad">Lost</span>}
      </div>
      <div className="who">
        <span className={`v3-ava p${tone6(deal.id)}`}>{initial(deal.contact?.name, deal.contact?.phone)}</span>
        <span>{contact}</span>
      </div>
      <div className="m">
        <span className="val">{formatMoney(deal.value, deal.currency)}</span>
        {deal.expected_close_date && (
          <span className="dt"><Calendar size={11} aria-hidden /> {formatDate(deal.expected_close_date)}</span>
        )}
        {assignee && <span className="v3-ava p4 as" title={assignee}>{initial(assignee)}</span>}
      </div>
    </button>
  );
}
