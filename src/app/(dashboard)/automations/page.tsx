"use client"

// src/app/(dashboard)/automations/page.tsx
//
// ── WHAT THIS PAGE IS ────────────────────────────────────────────────
// Automation Rules — background workflows that react to WhatsApp events.
// Not to be confused with Chat Flows (/journeys), the visual canvas that
// designs what the customer actually sees. Rules do things TO your data:
// tag, assign, create a deal, send a follow-up.
//
// ── WHY IT WAS REDESIGNED ────────────────────────────────────────────
// The page was dark slate + violet while the rest of the product is
// light. It read as a different application, and the vertical list gave
// every rule the same visual weight — you could not tell at a glance
// which were live, which had ever run, or which were doing nothing.
//
// It now uses the same card grid as /agents, so the two builders feel
// like one product, and each card leads with the state that matters:
// live or paused, what fires it, and whether it has actually run.
//
// ── COLOUR ───────────────────────────────────────────────────────────
// Used to hardcode WhatsApp's own palette here (#25D366 etc.), in its
// own local `--wa*` variables — which meant this page silently ignored
// the app's real theme in globals.css. Now maps onto the same --brand
// scale everything else uses, kept at three depths for the same reason
// as before: white text on the brightest tone reads poorly, so buttons
// carry the darkest one.
//   --brand        the accent — status dots, borders, tinted fills
//   --brand-deep   secondary emphasis (hover states)
//   --brand-press  primary buttons — the brightest tone under white
//                  text still fails contrast; the darkest passes AA
//                  comfortably and reads more considered.
//   --brand-100    the outgoing chat-bubble tint, used sparingly for chips.

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Zap, Plus, MoreVertical, Copy, Pencil, Trash2, FileText,
  MessageCircle, Clock, Users, PhoneCall, Loader2, Search,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { Automation } from "@/types"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AUTOMATION_TEMPLATES, type TemplateSlug } from "@/lib/automations/templates"
import { triggerMeta, formatRelative } from "@/lib/automations/trigger-meta"
import { useBusiness } from "@/hooks/use-business";
import { AutomationsV3 } from "@/v3/automations/automations"

const TEMPLATE_ORDER: TemplateSlug[] = [
  "welcome_message",
  "out_of_office",
  "lead_qualifier",
  "follow_up_reminder",
]

const TEMPLATE_ICON: Record<TemplateSlug, typeof Zap> = {
  welcome_message: MessageCircle,
  out_of_office: Clock,
  lead_qualifier: Users,
  follow_up_reminder: PhoneCall,
}

function ClassicAutomations() {
  const router = useRouter()
  const { businessId, loading: businessLoading } = useBusiness();
  const [automations, setAutomations] = useState<Automation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Automation | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [query, setQuery] = useState("")

  async function load() {
    try {
      if (businessLoading) return
      if (!businessId) { setAutomations([]); return }

      const supabase = createClient()
      const { data, error: fetchErr } = await supabase
        .from("automations")
        .select("*")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
      if (fetchErr) throw fetchErr
      setAutomations((data ?? []) as Automation[])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations")
    }
  }

  // businessId in the deps is what repaints this list when the
  // switcher changes business.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [businessId, businessLoading])

  async function toggleActive(a: Automation, next: boolean) {
    // Optimistic flip so the switch feels instant.
    setAutomations((prev) =>
      prev?.map((x) => (x.id === a.id ? { ...x, is_active: next } : x)) ?? prev,
    )
    const res = await fetch(`/api/automations/${a.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ is_active: next }),
    })
    if (!res.ok) {
      // Roll back on error.
      setAutomations((prev) =>
        prev?.map((x) => (x.id === a.id ? { ...x, is_active: !next } : x)) ?? prev,
      )
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? "Failed to update")
      return
    }
    toast.success(next ? "Rule activated" : "Rule paused")
  }

  async function duplicate(a: Automation) {
    const res = await fetch(`/api/automations/${a.id}/duplicate`, { method: "POST" })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? "Failed to duplicate")
      return
    }
    toast.success("Rule duplicated")
    load()
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const res = await fetch(`/api/automations/${pendingDelete.id}`, { method: "DELETE" })
    setDeleting(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? "Failed to delete")
      return
    }
    toast.success("Rule deleted")
    setPendingDelete(null)
    load()
  }

  /* ── states ── */

  if (error) {
    return (
      <div className="au-rules">
        <style>{css}</style>
        <div className="ar-empty">
          <div className="ar-empty-ic"><Zap size={22} /></div>
          <h3>Couldn&apos;t load your rules</h3>
          <p>{error}</p>
          <button className="ar-btn ar-btn-primary" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (automations === null) {
    return (
      <div className="au-rules">
        <style>{css}</style>
        <div className="ar-loading"><Loader2 size={20} className="ar-spin" /> Loading rules…</div>
      </div>
    )
  }

  const q = query.trim().toLowerCase()
  const visible = q
    ? automations.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          (a.description ?? "").toLowerCase().includes(q),
      )
    : automations

  const liveCount = automations.filter((a) => a.is_active).length
  // Templates are a starting point, not permanent furniture — once a
  // merchant has a few rules of their own they know what they're doing.
  const showTemplates = automations.length < 3

  return (
    <div className="au-rules">
      <style>{css}</style>

      {/* ── Header ── */}
      <header className="ar-head">
        <div className="ar-head-left">
          <span className="ar-head-ic"><Zap size={19} /></span>
          <div>
            <h1>Automation Rules</h1>
            <p>Background workflows that react to WhatsApp events — tag, assign, follow up.</p>
          </div>
        </div>
        <button className="ar-btn ar-btn-primary" onClick={() => router.push("/automations/new")}>
          <Plus size={15} /> Create Rule
        </button>
      </header>

      {/* ── Counts + search ──
          Only worth showing once there is something to count or filter. */}
      {automations.length > 0 && (
        <div className="ar-toolbar">
          <div className="ar-counts">
            <span className="ar-count"><i className="ar-dot live" /> {liveCount} live</span>
            <span className="ar-count"><i className="ar-dot off" /> {automations.length - liveCount} paused</span>
          </div>
          <div className="ar-search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search rules…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search rules"
            />
          </div>
        </div>
      )}

      {/* ── Quick-start templates ── */}
      {showTemplates && (
        <section className="ar-section">
          <h2 className="ar-section-label">Quick start</h2>
          <div className="ar-tpl-grid">
            {TEMPLATE_ORDER.map((slug) => {
              const t = AUTOMATION_TEMPLATES[slug]
              const Icon = TEMPLATE_ICON[slug]
              return (
                <button
                  key={slug}
                  className="ar-tpl"
                  onClick={() => router.push(`/automations/new?template=${slug}`)}
                >
                  <span className="ar-tpl-ic"><Icon size={17} /></span>
                  <span className="ar-tpl-body">
                    <strong>{t.name}</strong>
                    <span>{t.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* ── The rules ── */}
      {automations.length === 0 ? (
        <div className="ar-empty">
          <div className="ar-empty-ic"><Zap size={22} /></div>
          <h3>No rules yet</h3>
          <p>Start from a quick-start above, or build one from scratch.</p>
          <button className="ar-btn ar-btn-primary" onClick={() => router.push("/automations/new")}>
            <Plus size={15} /> Create Rule
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="ar-empty">
          <div className="ar-empty-ic"><Search size={22} /></div>
          <h3>Nothing matches “{query}”</h3>
          <p>Try a different search.</p>
        </div>
      ) : (
        <div className="ar-grid">
          {visible.map((a) => (
            <RuleCard
              key={a.id}
              automation={a}
              onToggle={(next) => toggleActive(a, next)}
              onEdit={() => router.push(`/automations/${a.id}/edit`)}
              onDuplicate={() => duplicate(a)}
              onLogs={() => router.push(`/automations/${a.id}/logs`)}
              onDelete={() => setPendingDelete(a)}
            />
          ))}
        </div>
      )}

      {/* ── Delete confirmation ── */}
      <Dialog open={!!pendingDelete} onOpenChange={(v) => !v && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete rule</DialogTitle>
            <DialogDescription>
              This permanently removes <strong>{pendingDelete?.name}</strong> and its run
              history. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ────────────────────────────── card ────────────────────────────── */

function RuleCard({
  automation, onToggle, onEdit, onDuplicate, onLogs, onDelete,
}: {
  automation: Automation
  onToggle: (next: boolean) => void
  onEdit: () => void
  onDuplicate: () => void
  onLogs: () => void
  onDelete: () => void
}) {
  const meta = triggerMeta(automation.trigger_type)
  const runs = automation.execution_count ?? 0
  const live = automation.is_active

  return (
    <article className={`ar-card ${live ? "" : "paused"}`}>
      <div className="ar-card-top">
        <span className="ar-ic"><Zap size={16} /></span>
        <div className="ar-card-body">
          <div className="ar-card-title-row">
            <h3>{automation.name}</h3>
            <span className={`ar-pill ${live ? "live" : "off"}`}>
              <i className={`ar-dot ${live ? "live" : "off"}`} />
              {live ? "Live" : "Paused"}
            </span>
          </div>
          {/* Cards with the same name and trigger type (several rules were
              literally titled "Tech Support Assistant" / "Order Tracking
              Bot" in the audit) are indistinguishable without a description
              — fall back to the creation date so every card still has a
              second line to tell it apart by. */}
          {automation.description ? (
            <p className="ar-card-desc">{automation.description}</p>
          ) : (
            <p className="ar-card-desc ar-card-desc-muted">Created {formatRelative(automation.created_at)}</p>
          )}
        </div>
      </div>

      <div className="ar-chips">
        <span className="ar-chip trigger">{meta.label}</span>
        {/* A rule that has never run is the single most useful thing to
            surface — it usually means the trigger never matches. */}
        <span className={`ar-chip ${runs === 0 ? "quiet" : "runs"}`}>
          {runs === 0 ? "Never run" : `${runs.toLocaleString("en-IN")} run${runs === 1 ? "" : "s"}`}
        </span>
      </div>

      <p className="ar-meta">Last fired {formatRelative(automation.last_executed_at)}</p>

      <div className="ar-card-actions">
        <button className="ar-btn ar-btn-primary ar-btn-sm" onClick={onEdit}>
          <Pencil size={13} /> Edit
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={live}
          aria-label={live ? "Pause rule" : "Activate rule"}
          className={`ar-toggle ${live ? "on" : ""}`}
          onClick={() => onToggle(!live)}
        >
          <span className="ar-knob" />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger className="ar-icon-btn" aria-label="More actions">
            <MoreVertical size={15} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onLogs}>
              <FileText className="h-4 w-4" /> Run history
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDuplicate}>
              <Copy className="h-4 w-4" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onDelete} className="text-red-600">
              <Trash2 className="h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  )
}

/* ────────────────────────────── styles ────────────────────────────── */

const css = `
/* ============================================================================
   AUTOMATIONS PAGE — fully themed from globals.css
   ============================================================================
   Previously redeclared --ink, --muted, --faint, --ground, --line locally.
   Now inherits ALL semantic tokens from :root in globals.css.
   Local aliases map legacy names to the global tokens so the many
   "var(--muted)" / "var(--faint)" / "var(--ground)" / "var(--surface)"
   references below keep working. Edit globals.css to retheme everywhere.
   ============================================================================ */
.au-rules{
  --muted:  var(--ink-2);
  --faint:  var(--ink-3);
  --ground: var(--canvas);
  --radius: var(--radius-xl);
  font-family:var(--font-sans);
  color:var(--ink);
  display:flex;flex-direction:column;gap:16px;padding-bottom:80px}
@media(min-width:1024px){.au-rules{padding-bottom:16px}}
.au-rules h1,.au-rules h2,.au-rules h3{font-family:var(--font-display);
  letter-spacing:-.03em;margin:0;color:var(--ink)}
.ar-spin{animation:arSpin .8s linear infinite}
@keyframes arSpin{to{transform:rotate(360deg)}}
.ar-loading{display:flex;align-items:center;justify-content:center;gap:10px;height:220px;
  color:var(--muted);font-size:14px;font-weight:600}

/* header */
.ar-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;
  background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px 20px}
.ar-head-left{display:flex;align-items:center;gap:13px}
.ar-head-ic{display:grid;place-items:center;width:42px;height:42px;border-radius:13px;flex-shrink:0;
  background:var(--brand-50);color:var(--brand-press)}
.ar-head h1{font-size:20px;font-weight:800}
.ar-head p{font-size:13px;color:var(--muted);margin:3px 0 0;line-height:1.45}

/* buttons */
.ar-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:none;cursor:pointer;
  font-family:inherit;font-size:13px;font-weight:700;padding:11px 18px;border-radius:11px;transition:.16s;
  white-space:nowrap;text-decoration:none}
.ar-btn:disabled{opacity:.55;cursor:default;transform:none!important}
.ar-btn-primary{background:var(--brand);color:#fff;box-shadow:var(--shadow-brand)}
.ar-btn-primary:hover:not(:disabled){background:var(--brand-deep);transform:translateY(-1px);
  box-shadow:var(--shadow-brand-hover)}
.ar-btn-sm{padding:8px 14px;font-size:12.5px}
.ar-icon-btn{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;flex-shrink:0;
  border:1px solid var(--line);background:var(--surface);color:var(--muted);cursor:pointer;transition:.15s}
.ar-icon-btn:hover{background:var(--brand-50);border-color:var(--brand);color:var(--brand-press)}

/* toolbar */
.ar-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.ar-counts{display:flex;gap:14px}
.ar-count{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;color:var(--muted)}
.ar-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0;display:inline-block}
.ar-dot.live{background:var(--brand);box-shadow:0 0 0 3px rgba(0,133,90,.18)}
.ar-dot.off{background:var(--line-strong)}
.ar-search{display:flex;align-items:center;gap:9px;background:var(--surface);border:1px solid var(--line);
  border-radius:11px;padding:0 14px;max-width:300px;flex:1;transition:.15s}
.ar-search:focus-within{border-color:var(--brand);box-shadow:0 0 0 3px rgba(0,133,90,.16)}
.ar-search svg{color:var(--faint);flex-shrink:0}
.ar-search input{border:none;outline:none;background:none;font-family:inherit;font-size:13.5px;
  padding:10px 0;width:100%;color:var(--ink)}

/* templates */
.ar-section{display:flex;flex-direction:column;gap:10px}
.ar-section-label{font-size:11px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;
  color:var(--faint);font-family:"Plus Jakarta Sans",sans-serif}
.ar-tpl-grid{display:grid;grid-template-columns:1fr;gap:10px}
@media(min-width:640px){.ar-tpl-grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1100px){.ar-tpl-grid{grid-template-columns:repeat(4,1fr)}}
.ar-tpl{display:flex;gap:11px;align-items:flex-start;text-align:left;background:var(--surface);
  border:1px solid var(--line);border-radius:14px;padding:14px;cursor:pointer;font-family:inherit;
  transition:.16s}
.ar-tpl:hover{border-color:var(--brand);background:var(--brand-50);transform:translateY(-1px)}
.ar-tpl-ic{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;flex-shrink:0;
  background:var(--brand-50);color:var(--brand-press)}
.ar-tpl:hover .ar-tpl-ic{background:var(--surface)}
.ar-tpl-body{min-width:0}
.ar-tpl-body strong{display:block;font-size:13.5px;font-weight:750;font-family:"Sora",sans-serif;
  letter-spacing:-.02em}
.ar-tpl-body span{display:block;font-size:11.5px;color:var(--muted);line-height:1.45;margin-top:2px}

/* rule cards */
.ar-grid{display:grid;grid-template-columns:1fr;gap:14px}
@media(min-width:680px){.ar-grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1100px){.ar-grid{grid-template-columns:repeat(3,1fr)}}
.ar-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px;
  display:flex;flex-direction:column;transition:.18s;position:relative;overflow:hidden}
/* A live rule gets a green edge — state you can read across the grid
   without parsing any text. */
.ar-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--brand)}
.ar-card.paused::before{background:var(--line-strong)}
.ar-card:hover{border-color:var(--line-strong);box-shadow:var(--shadow-md);transform:translateY(-2px)}
.ar-card.paused{background:var(--surface-2)}
.ar-card.paused .ar-card-body h3{color:var(--muted)}
.ar-card-top{display:flex;gap:12px;align-items:flex-start}
.ar-ic{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;flex-shrink:0;
  background:var(--brand-50);color:var(--brand-press)}
.ar-card.paused .ar-ic{background:var(--canvas);color:var(--faint)}
.ar-card-body{flex:1;min-width:0}
.ar-card-title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.ar-card h3{font-size:14.5px;font-weight:750;line-height:1.3}
.ar-card-desc{font-size:12.5px;color:var(--muted);margin:4px 0 0;line-height:1.5}
.ar-card-desc-muted{font-style:italic;opacity:.75}
.ar-pill{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:800;padding:3px 9px;
  border-radius:99px;white-space:nowrap;flex-shrink:0}
.ar-pill.live{background:var(--brand-50);color:var(--brand-press)}
.ar-pill.off{background:var(--canvas);color:var(--faint)}
.ar-chips{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 8px;flex:1;align-content:flex-start}
.ar-chip{font-size:10.5px;font-weight:700;padding:4px 10px;border-radius:99px;white-space:nowrap}
/* Chip colours use globals.css semantic tokens — one source of truth */
.ar-chip.trigger{background:var(--brand-100);color:var(--brand-press)}
.ar-chip.runs{background:var(--brand-50);color:var(--brand-press)}
.ar-chip.quiet{background:var(--amber-50);color:var(--amber)}
.ar-meta{font-size:11px;color:var(--faint);margin:0 0 14px}
.ar-card-actions{display:flex;gap:8px;align-items:center}
.ar-card-actions .ar-btn{flex:1}

/* toggle */
.ar-toggle{position:relative;width:42px;height:24px;border-radius:99px;background:var(--line-strong);border:none;
  cursor:pointer;transition:.2s;flex-shrink:0;padding:0}
.ar-toggle.on{background:var(--brand)}
.ar-toggle:focus-visible{outline:2px solid var(--brand-press);outline-offset:2px}
.ar-knob{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--surface);
  transition:.2s;box-shadow:var(--shadow-xs)}
.ar-toggle.on .ar-knob{left:21px}

/* empty */
.ar-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:56px 20px;
  background:var(--surface);border:1px solid var(--line);border-radius:var(--radius)}
.ar-empty-ic{display:grid;place-items:center;width:56px;height:56px;border-radius:17px;
  background:var(--brand-50);color:var(--brand-press);margin-bottom:4px}
.ar-empty h3{font-size:16px;font-weight:750}
.ar-empty p{font-size:13px;color:var(--muted);max-width:340px;line-height:1.55;margin:0 0 10px}

@media(prefers-reduced-motion:reduce){.au-rules *{transition:none!important;animation:none!important}}
`

export default function AutomationsPage() {
  return process.env.NEXT_PUBLIC_AUTOMATIONS_V3 === "off" ? <ClassicAutomations /> : <AutomationsV3 />
}
