"use client";

// src/v3/pipelines/pipeline-board.tsx — the stage columns (v3 look).
// Drag-and-drop logic (dnd-kit, 5px activation, keyboard sensor) is unchanged.

import { useMemo, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors,
  useDroppable, useDraggable, closestCorners,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import type { Deal, PipelineStage } from "@/types";
import { Plus } from "lucide-react";
import { DealCard, formatMoney } from "./deal-card";

interface Props {
  stages: PipelineStage[];
  deals: Deal[];
  currency: string;
  onDealMoved: (dealId: string, newStageId: string) => void;
  onAddDeal: (stageId: string) => void;
  onEditDeal: (deal: Deal) => void;
}

export function PipelineBoardV3({ stages, deals, currency, onDealMoved, onAddDeal, onEditDeal }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sorted = useMemo(() => [...stages].sort((a, b) => a.position - b.position), [stages]);
  const byStage = useMemo(() => {
    const map = new Map<string, Deal[]>();
    for (const s of sorted) map.set(s.id, []);
    for (const d of deals) map.get(d.stage_id)?.push(d);
    return map;
  }, [sorted, deals]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  const active = activeId ? deals.find((d) => d.id === activeId) ?? null : null;

  function onDragStart(e: DragStartEvent) { setActiveId(String(e.active.id)); }
  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active: a, over } = e;
    if (!over) return;
    const deal = deals.find((d) => d.id === String(a.id));
    const target = String(over.id);
    if (!deal || deal.stage_id === target || !sorted.some((s) => s.id === target)) return;
    onDealMoved(deal.id, target);
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners}
      onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="pl3-board" aria-label="Deal board">
        {sorted.map((stage) => {
          const list = byStage.get(stage.id) ?? [];
          const total = list.reduce((s, d) => s + Number(d.value || 0), 0);
          return (
            <Column key={stage.id} stage={stage} deals={list} total={formatMoney(total, currency)}
              onAddDeal={onAddDeal} onEditDeal={onEditDeal} />
          );
        })}
      </div>
      <DragOverlay dropAnimation={{ duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {active ? (
          <DealCard deal={active} stage={sorted.find((s) => s.id === active.stage_id) ?? null} onEdit={() => {}} isOverlay />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({ stage, deals, total, onAddDeal, onEditDeal }: {
  stage: PipelineStage; deals: Deal[]; total: string;
  onAddDeal: (id: string) => void; onEditDeal: (d: Deal) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section className="pl3-side" aria-label={stage.name}>
      <div className="pl3-hd">
        <b><i style={{ background: stage.color }} /><span>{stage.name}<small>{deals.length} deal{deals.length === 1 ? "" : "s"} · {total}</small></span></b>
      </div>
      <div ref={setNodeRef} className={`pl3-drop${isOver ? " over" : ""}`}>
        {deals.length === 0 ? (
          <div className="pl3-none">Drop a deal here</div>
        ) : (
          deals.map((d) => <Draggable key={d.id} deal={d} stage={stage} onEdit={onEditDeal} />)
        )}
      </div>
      <button type="button" className="pl3-add" onClick={() => onAddDeal(stage.id)}>
        <Plus size={13} aria-hidden /> Add deal
      </button>
    </section>
  );
}

function Draggable({ deal, stage, onEdit }: { deal: Deal; stage: PipelineStage; onEdit: (d: Deal) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} style={{ opacity: isDragging ? 0.3 : 1, touchAction: "none" }}>
      <DealCard deal={deal} stage={stage} onEdit={onEdit} />
    </div>
  );
}
