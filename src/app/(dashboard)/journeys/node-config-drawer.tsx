/* eslint-disable @typescript-eslint/no-explicit-any --
 * Node config drafts are schema-less by design: each node type
 * stores different keys, validated server-side on save. */
"use client";

import { useState } from "react";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Plus, X, Save, Trash2,
  MessageSquare, Image as ImageIcon, List as ListIcon, BookOpen,
  Package, Boxes, FileText, UserCheck, TrendingUp, GitBranch, Webhook, Tag,
  type LucideIcon,
} from "lucide-react";
import type { Node } from "reactflow";
import type { NodeType } from "@/types/journey";
import { NODE_CATALOG } from "@/types/journey";

// Same icon set the canvas nodes use (src/types/journey.ts NODE_CATALOG
// names each node's icon by this string), so the drawer header always
// matches the node you clicked instead of a generic gear glyph.
const NODE_ICONS: Record<string, LucideIcon> = {
  MessageSquare, Image: ImageIcon, List: ListIcon, BookOpen, Package, Boxes, FileText,
  UserCheck, TrendingUp, GitBranch, Webhook, Tag,
};

interface NodeConfigDrawerProps {
  node: Node | null;
  open: boolean;
  onClose: () => void;
  onSave: (nodeId: string, data: Record<string, unknown>) => void;
  /** Removes the node entirely (and any edges touching it). Optional so
   *  the drawer still works if a caller doesn't wire deletion up yet. */
  onDelete?: (nodeId: string) => void;
}

export function NodeConfigDrawer({ node, open, onClose, onSave, onDelete }: NodeConfigDrawerProps) {
  const [draft, setDraft] = useState<Record<string, any>>({});
  // Reset the draft when a different node is selected. Adjusting state
  // during render (instead of in an effect) avoids an extra re-render
  // and the react-hooks/set-state-in-effect lint error.
  const [prevNodeId, setPrevNodeId] = useState<string | null>(null);
  if (node && node.id !== prevNodeId) {
    setPrevNodeId(node.id);
    setDraft({ ...node.data });
  }

  if (!node) return null;

  const nodeType = (node.data?.nodeType ?? node.type) as NodeType;
  const meta = NODE_CATALOG.find((m) => m.type === nodeType);
  const HeaderIcon = NODE_ICONS[meta?.icon ?? ""] ?? MessageSquare;
  const accent = meta?.accent ?? "#10b981";

  function save() {
    onSave(node!.id, draft);
    onClose();
  }

  function remove() {
    if (!node) return;
    if (!confirm(`Delete this "${meta?.label ?? "step"}" node? This can't be undone.`)) return;
    onDelete?.(node.id);
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md bg-white border-l border-[var(--line)] overflow-y-auto">
        <SheetHeader className="border-b border-[var(--line)] px-6 pb-4">
          <div className="flex items-center gap-3">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ background: accent, boxShadow: `0 4px 10px ${accent}40` }}
            >
              <HeaderIcon className="size-4.5" />
            </div>
            <div className="min-w-0">
              <SheetTitle className="text-base font-bold text-[var(--ink)]" style={{ fontFamily: "var(--font-display)" }}>
                Configure {meta?.label ?? "Node"}
              </SheetTitle>
              <SheetDescription className="text-xs text-[var(--ink-3)]">
                {meta?.group} · Set up what this node does
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* px-6 matches the footer's own side padding below — without
            it, fields ran flush to the panel's left/right edges while
            the footer buttons stayed properly inset, which is exactly
            the lopsided look that was flagged. */}
        <div className="space-y-4 px-6 py-5">
          <NodeFormBody nodeType={nodeType} draft={draft} setDraft={setDraft} />
        </div>

        <div className="sticky bottom-0 -mx-6 border-t border-[var(--line)] bg-white px-6 py-3 flex items-center justify-between gap-2">
          {onDelete ? (
            <button
              onClick={remove}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--rose-200)] bg-white px-3 py-2 text-xs font-bold text-[var(--rose)] hover:bg-[var(--rose-50)]"
            >
              <Trash2 className="size-3.5" /> Delete
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-bold text-[var(--ink-2)] hover:bg-[var(--surface-2)]"
            >
              Cancel
            </button>
            <button
              onClick={save}
              className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white"
              style={{
                background: "linear-gradient(135deg,#10b981,#059669)",
                boxShadow: "0 4px 12px rgba(16,185,129,.3)",
              }}
            >
              <Save className="size-3.5" /> Save Node
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function NodeFormBody({
  nodeType, draft, setDraft,
}: {
  nodeType: NodeType;
  draft: Record<string, any>;
  setDraft: (d: Record<string, any>) => void;
}) {
  const set = (k: string, v: unknown) => setDraft({ ...draft, [k]: v });

  // TEXT_BUTTONS — message text + up to 3 reply buttons
  if (nodeType === "TEXT_BUTTONS") {
    const buttons: string[] = draft.buttons ?? [];
    return (
      <>
        <Field label="Message text">
          <textarea
            value={draft.text ?? ""}
            onChange={(e) => set("text", e.target.value)}
            placeholder="Hi! How can we help you today?"
            rows={4}
            className={inputCls}
          />
        </Field>
        <Field label={`Buttons (${buttons.length}/3)`}>
          <div className="space-y-2">
            {buttons.map((btn, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={btn}
                  onChange={(e) => {
                    const next = [...buttons];
                    next[i] = e.target.value;
                    set("buttons", next);
                  }}
                  placeholder={`Button ${i + 1} text`}
                  className={`${inputCls} flex-1`}
                />
                <button
                  onClick={() => set("buttons", buttons.filter((_, idx) => idx !== i))}
                  className="rounded-lg border border-[var(--line)] p-2 text-[var(--ink-3)] hover:bg-[var(--rose-50)] hover:text-[var(--rose)]"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {buttons.length < 3 && (
              <button
                onClick={() => set("buttons", [...buttons, ""])}
                className="flex items-center gap-1 rounded-lg border border-dashed border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--ink-3)] hover:border-[var(--brand)] hover:text-[var(--brand-deep)]"
              >
                <Plus className="size-3" /> Add button
              </button>
            )}
          </div>
        </Field>
      </>
    );
  }

  // MEDIA_BUTTONS — media URL + caption + buttons
  if (nodeType === "MEDIA_BUTTONS") {
    return (
      <>
        <Field label="Media type">
          <Picker value={draft.mediaType ?? "image"} onChange={(v) => set("mediaType", v)} options={[
            { value: "image", label: "Image" },
            { value: "video", label: "Video" },
            { value: "document", label: "Document" },
          ]} />
        </Field>
        <Field label="Media URL">
          <input
            value={draft.mediaUrl ?? ""}
            onChange={(e) => set("mediaUrl", e.target.value)}
            placeholder="https://yourcdn.com/banner.jpg"
            className={inputCls}
          />
        </Field>
        <Field label="Caption">
          <textarea value={draft.caption ?? ""} onChange={(e) => set("caption", e.target.value)} rows={3} className={inputCls} />
        </Field>
      </>
    );
  }

  // LIST — header + body + button text + the selectable rows themselves.
  // The runner (src/lib/journeys/runner.ts) sends a real WhatsApp list
  // message only when data.rows (or data.sections) has at least one row
  // with a title — without rows it silently falls back to plain text,
  // so this editor is required, not optional.
  if (nodeType === "LIST") {
    const rows: string[] = draft.rows ?? [];
    return (
      <>
        <Field label="Header"><input value={draft.header ?? ""} onChange={(e) => set("header", e.target.value)} className={inputCls} /></Field>
        <Field label="Body"><textarea value={draft.body ?? ""} onChange={(e) => set("body", e.target.value)} rows={3} className={inputCls} /></Field>
        <Field label="Button text"><input value={draft.buttonText ?? "Select"} onChange={(e) => set("buttonText", e.target.value)} className={inputCls} /></Field>
        <Field label={`List options (${rows.length}/10)`}>
          <div className="space-y-2">
            {rows.map((row, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={row}
                  onChange={(e) => {
                    const next = [...rows];
                    next[i] = e.target.value;
                    set("rows", next);
                  }}
                  placeholder={`Option ${i + 1} text`}
                  className={`${inputCls} flex-1`}
                />
                <button
                  onClick={() => set("rows", rows.filter((_, idx) => idx !== i))}
                  className="rounded-lg border border-[var(--line)] p-2 text-[var(--ink-3)] hover:bg-[var(--rose-50)] hover:text-[var(--rose)]"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            {rows.length < 10 && (
              <button
                onClick={() => set("rows", [...rows, ""])}
                className="flex items-center gap-1 rounded-lg border border-dashed border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--ink-3)] hover:border-[var(--brand)] hover:text-[var(--brand-deep)]"
              >
                <Plus className="size-3" /> Add option
              </button>
            )}
            {rows.length === 0 && (
              <p className="text-[11px] text-[var(--amber)]">Without at least one option, this sends as a plain text message instead of a list.</p>
            )}
          </div>
        </Field>
      </>
    );
  }

  // CATALOGUE / SINGLE_PRODUCT / MULTI_PRODUCT
  if (nodeType === "CATALOGUE" || nodeType === "SINGLE_PRODUCT" || nodeType === "MULTI_PRODUCT") {
    return (
      <>
        <Field label="Catalog ID"><input value={draft.catalogId ?? ""} onChange={(e) => set("catalogId", e.target.value)} placeholder="From Meta Commerce Manager" className={`${inputCls} font-mono text-xs`} /></Field>
        {nodeType !== "CATALOGUE" && (
          <Field label="Product retailer IDs (comma-separated)">
            <input value={draft.productIds ?? ""} onChange={(e) => set("productIds", e.target.value)} className={`${inputCls} font-mono text-xs`} />
          </Field>
        )}
        <Field label="Message text"><textarea value={draft.text ?? ""} onChange={(e) => set("text", e.target.value)} rows={3} className={inputCls} /></Field>
      </>
    );
  }

  // TEMPLATE
  if (nodeType === "TEMPLATE") {
    return (
      <>
        <Field label="Template name"><input value={draft.templateName ?? ""} onChange={(e) => set("templateName", e.target.value)} placeholder="welcome_msg" className={`${inputCls} font-mono`} /></Field>
        <Field label="Language"><input value={draft.language ?? "en"} onChange={(e) => set("language", e.target.value)} className={inputCls} /></Field>
        <Field label="Template variables (JSON)">
          <textarea
            value={draft.variables ?? "{}"}
            onChange={(e) => set("variables", e.target.value)}
            placeholder='{"name": "{{contact.name}}", "order_id": "{{order_id}}"}'
            rows={4}
            className={`${inputCls} font-mono text-xs`}
          />
        </Field>
      </>
    );
  }

  // HANDOFF_TO_HUMAN
  if (nodeType === "HANDOFF_TO_HUMAN") {
    return (
      <>
        <Field label="Notification message to agent">
          <textarea value={draft.notification ?? ""} onChange={(e) => set("notification", e.target.value)} placeholder="Customer needs help with their order" rows={3} className={inputCls} />
        </Field>
        <Field label="Assign to (agent ID, optional)"><input value={draft.assignTo ?? ""} onChange={(e) => set("assignTo", e.target.value)} className={inputCls} /></Field>
        <Field label="Message to customer">
          <textarea value={draft.customerMessage ?? "An agent will reply shortly."} onChange={(e) => set("customerMessage", e.target.value)} rows={2} className={inputCls} />
        </Field>
      </>
    );
  }

  // CONVERSION_EVENT
  if (nodeType === "CONVERSION_EVENT") {
    return (
      <>
        <Field label="Event name">
          <Picker value={draft.eventName ?? "Purchase"} onChange={(v) => set("eventName", v)} options={[
            { value: "Purchase", label: "Purchase" },
            { value: "Lead", label: "Lead" },
            { value: "AddToCart", label: "Add To Cart" },
            { value: "InitiateCheckout", label: "Initiate Checkout" },
            { value: "Subscribe", label: "Subscribe" },
            { value: "Contact", label: "Contact" },
          ]} />
        </Field>
        <Field label="Value (optional)"><input type="number" value={draft.value ?? ""} onChange={(e) => set("value", e.target.value)} placeholder="500" className={inputCls} /></Field>
        <Field label="Currency"><input value={draft.currency ?? "INR"} onChange={(e) => set("currency", e.target.value)} className={inputCls} /></Field>
      </>
    );
  }

  // CONDITION
  if (nodeType === "CONDITION") {
    return (
      <>
        <Field label="Variable to check"><input value={draft.variable ?? ""} onChange={(e) => set("variable", e.target.value)} placeholder="contact.tag or last_message" className={`${inputCls} font-mono text-xs`} /></Field>
        <Field label="Operator">
          <Picker value={draft.operator ?? "equals"} onChange={(v) => set("operator", v)} options={[
            { value: "equals", label: "Equals" },
            { value: "contains", label: "Contains" },
            { value: "starts_with", label: "Starts with" },
            { value: "greater_than", label: "Greater than" },
            { value: "less_than", label: "Less than" },
            { value: "exists", label: "Exists" },
          ]} />
        </Field>
        <Field label="Compare value"><input value={draft.value ?? ""} onChange={(e) => set("value", e.target.value)} className={inputCls} /></Field>
        <p className="text-[11px] text-[var(--ink-3)]">This node has two output handles: Yes (right) and No (down). Connect each branch.</p>
      </>
    );
  }

  // WEBHOOK_CALL — the runner (src/lib/journeys/runner.ts) fires this by
  // reading data.endpoint + data.method directly off the node, so those
  // are the fields that actually have to be saved here.
  if (nodeType === "WEBHOOK_CALL") {
    return (
      <>
        <Field label="HTTP method">
          <Picker value={draft.method ?? "POST"} onChange={(v) => set("method", v)} options={[
            { value: "GET", label: "GET" },
            { value: "POST", label: "POST" },
          ]} />
        </Field>
        <Field label="API endpoint URL">
          <input
            value={draft.endpoint ?? ""}
            onChange={(e) => set("endpoint", e.target.value)}
            placeholder="https://api.yourstore.com/webhook/orders"
            className={`${inputCls} font-mono text-xs`}
          />
        </Field>
        <p className="text-[11px] text-[var(--ink-3)]">
          This URL gets called for every contact who reaches this step. Saved action templates from the Actions tab are a future shortcut here — for now, paste the endpoint directly.
        </p>
      </>
    );
  }

  // TAG_CONTACT
  if (nodeType === "TAG_CONTACT") {
    return (
      <>
        <Field label="Operation">
          <Picker value={draft.operation ?? "add"} onChange={(v) => set("operation", v)} options={[
            { value: "add", label: "Add tag" },
            { value: "remove", label: "Remove tag" },
          ]} />
        </Field>
        <Field label="Tag name"><input value={draft.tagName ?? ""} onChange={(e) => set("tagName", e.target.value)} placeholder="vip-customer" className={inputCls} /></Field>
      </>
    );
  }

  // Fallback
  return (
    <Field label="Notes">
      <textarea value={draft.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={4} className={inputCls} />
    </Field>
  );
}

const inputCls =
  "w-full rounded-lg border border-[var(--line)] bg-white p-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-200)]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-bold text-[var(--ink-2)]">{label}</label>
      {children}
    </div>
  );
}

/**
 * Styled dropdown used for every node-config choice field. Replaces the
 * browser's native <select>, whose menu renders in OS chrome (system
 * font, default blue highlight) instead of the app's own look — the
 * clearest "this feels unfinished" signal on the whole canvas.
 */
function Picker({
  value, onChange, options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger className="w-full rounded-lg border border-[var(--line)] bg-white p-2.5 h-auto text-sm text-[var(--ink)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-200)]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
