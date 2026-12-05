"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Contact, Conversation, Deal, ContactNote, Tag } from "@/types";
import {
  Phone,
  Mail,
  Copy,
  Check,
  User,
  Tag as TagIcon,
  DollarSign,
  StickyNote,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";

interface ContactSidebarProps {
  contact: Contact | null;
  /** Optional — lets the panel show the conversation owner. */
  conversation?: Conversation | null;
}

interface ActivityItem {
  at: string;
  text: string;
}

const SOURCE_LABELS: Record<string, string> = {
  meta_ads: "Meta ad",
  facebook: "Facebook",
  instagram: "Instagram",
  website: "Website",
  widget: "Website chat",
  whatsapp: "WhatsApp",
  csv_import: "CSV import",
  manual_add: "Added manually",
  whatsapp_reply: "WhatsApp reply",
  click_to_whatsapp: "Click to WhatsApp",
};
const prettySource = (s?: string | null) =>
  s ? SOURCE_LABELS[s] ?? s.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : null;

const OPT_IN: Record<string, { label: string; cls: string }> = {
  opted_in: { label: "Opted in", cls: "bg-[var(--brand-50)] text-[var(--brand-deep)] ring-[var(--brand-200)]" },
  opted_out: { label: "Opted out", cls: "bg-[var(--rose-50)] text-[var(--rose)] ring-[var(--rose-200)]" },
  pending: { label: "Pending", cls: "bg-[var(--amber-50)] text-[var(--amber)] ring-[var(--amber-200)]" },
  unknown: { label: "Unknown", cls: "bg-[var(--soft)] text-[var(--ink-3)] ring-[var(--line)]" },
};

export function ContactSidebar({ contact, conversation }: ContactSidebarProps) {
  const [leadSource, setLeadSource] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [notes, setNotes] = useState<ContactNote[]>([]);
  const [tags, setTags] = useState<(Tag & { contact_tag_id: string })[]>([]);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const fetchContactData = useCallback(async () => {
    if (!contact) return;

    const supabase = createClient();

    // Fetch deals, notes, and tags in parallel
    const [dealsRes, notesRes, tagsRes] = await Promise.all([
      supabase
        .from("deals")
        .select("*, stage:pipeline_stages(*)")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_notes")
        .select("*")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_tags")
        .select("id, tag_id, tags(*)")
        .eq("contact_id", contact.id),
    ]);

    if (dealsRes.data) setDeals(dealsRes.data);
    if (notesRes.data) setNotes(notesRes.data);
    if (tagsRes.data) {
      const mapped = tagsRes.data
        .filter((ct: Record<string, unknown>) => ct.tags)
        .map((ct: Record<string, unknown>) => ({
          ...(ct.tags as Tag),
          contact_tag_id: ct.id as string,
        }));
      setTags(mapped);
    }
  }, [contact]);

  // Load on contact change. setContactData/setTags run inside async
  // Supabase callbacks, not synchronously in the effect body.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchContactData();
  }, [fetchContactData]);

  // Source (latest lead for this phone), owner (conversation assignee) and activity timeline.
  // Everything is best-effort: a failed query just leaves that part empty.
  useEffect(() => {
    if (!contact) return;
    let cancelled = false;
    const supabase = createClient();
    (async () => {
      const [leadRes, bcRes, dealRes, noteRes] = await Promise.all([
        supabase.from("leads").select("source").eq("phone", contact.phone).order("created_at", { ascending: false }).limit(1),
        supabase
          .from("broadcast_recipients")
          .select("sent_at, delivered_at, replied_at, broadcast:broadcasts(name)")
          .eq("contact_id", contact.id)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase.from("deals").select("title, created_at").eq("contact_id", contact.id).order("created_at", { ascending: false }).limit(3),
        supabase.from("contact_notes").select("created_at").eq("contact_id", contact.id).order("created_at", { ascending: false }).limit(3),
      ]);
      if (cancelled) return;
      setLeadSource((leadRes.data?.[0] as { source?: string } | undefined)?.source ?? null);

      const items: ActivityItem[] = [];
      for (const r of (bcRes.data ?? []) as unknown as {
        sent_at?: string; delivered_at?: string; replied_at?: string;
        broadcast?: { name?: string } | { name?: string }[] | null;
      }[]) {
        const b = Array.isArray(r.broadcast) ? r.broadcast[0] : r.broadcast;
        const name = b?.name ? `“${b.name}”` : "a broadcast";
        if (r.replied_at) items.push({ at: r.replied_at, text: `Replied to ${name}` });
        if (r.delivered_at) items.push({ at: r.delivered_at, text: `Broadcast ${name} delivered` });
        else if (r.sent_at) items.push({ at: r.sent_at, text: `Broadcast ${name} sent` });
      }
      for (const d of (dealRes.data ?? []) as { title: string; created_at: string }[])
        items.push({ at: d.created_at, text: `Deal created: ${d.title}` });
      for (const n of (noteRes.data ?? []) as { created_at: string }[])
        items.push({ at: n.created_at, text: "Note added" });
      if (contact.opt_in_at) items.push({ at: contact.opt_in_at, text: "Opted in" });
      if (contact.opted_out_at) items.push({ at: contact.opted_out_at, text: "Opted out" });
      items.push({
        at: contact.created_at,
        text: contact.opt_in_source ? `Added (${prettySource(contact.opt_in_source)})` : "Added to contacts",
      });
      items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
      setActivity(items.slice(0, 8));
    })();
    return () => {
      cancelled = true;
    };
  }, [contact]);

  const assigneeId = conversation?.assigned_agent_id ?? null;
  useEffect(() => {
    if (!assigneeId) return;
    let cancelled = false;
    createClient()
      .from("profiles")
      .select("full_name")
      .eq("user_id", assigneeId)
      .maybeSingle()
      .then(({ data }: { data: { full_name?: string } | null }) => {
        if (!cancelled) setOwnerName(data?.full_name ?? "Assigned");
      });
    return () => {
      cancelled = true;
    };
  }, [assigneeId]);

  const handleCopyPhone = useCallback(async () => {
    if (!contact?.phone) return;
    await navigator.clipboard.writeText(contact.phone);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    // Dep is the whole `contact` object (not `contact?.phone`) so the
    // React Compiler's inference agrees with the manual dep list —
    // fixes the `preserve-manual-memoization` lint error.
  }, [contact]);

  const handleAddNote = useCallback(async () => {
    if (!contact || !newNote.trim()) return;
    setAddingNote(true);

    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;

    const { data, error } = await supabase
      .from("contact_notes")
      .insert({
        contact_id: contact.id,
        user_id: user?.id,
        note_text: newNote.trim(),
      })
      .select()
      .single();

    if (!error && data) {
      setNotes((prev) => [data, ...prev]);
      setNewNote("");
    }
    setAddingNote(false);
  }, [contact, newNote]);

  if (!contact) {
    return (
      <div className="flex h-full w-[280px] items-center justify-center border-l border-[var(--line)] bg-[var(--surface)]">
        <p className="text-sm text-slate-400">Select a conversation</p>
      </div>
    );
  }

  const displayName = contact.name || contact.phone;
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <div className="flex h-full w-[280px] flex-col border-l border-[var(--line)] bg-[var(--surface)]">
      <ScrollArea className="flex-1">
        <div>
          {/* Contact Info */}
          <div className="flex flex-col items-center border-b border-[var(--line)] bg-[var(--surface)] px-4 pb-4 pt-5 text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--brand-50)] text-lg font-bold text-[var(--brand-deep)] ring-1 ring-[var(--brand-200)]"
            >
              {contact.avatar_url ? (
                <img
                  src={contact.avatar_url}
                  alt={displayName}
                  className="h-14 w-14 rounded-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <h3 className="mt-2.5 text-[14.5px] font-semibold text-[var(--ink)]">
              {displayName}
            </h3>
            {contact.company && (
              <p className="text-xs text-slate-400">{contact.company}</p>
            )}

            {/* Phone / email */}
            <div className="mt-3 w-full space-y-1 border-t border-[var(--line)] pt-3">
              <button
                onClick={handleCopyPhone}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-500 transition-colors hover:bg-[#f2f4f7]"
              >
                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="flex-1 truncate text-left">{contact.phone}</span>
                {copied ? (
                  <Check className="h-3 w-3 shrink-0 text-[var(--brand-deep)]" />
                ) : (
                  <Copy className="h-3 w-3 shrink-0 text-slate-400" />
                )}
              </button>

              {contact.email && (
                <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-500">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{contact.email}</span>
                </div>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <div className="text-[11.5px] font-semibold uppercase tracking-[.07em] text-[var(--ink-3)]">Details</div>
            <dl className="mt-2.5 space-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--ink-3)]">Source</dt>
                <dd className="truncate text-right text-[var(--ink)]">
                  {prettySource(leadSource) ?? prettySource(contact.opt_in_source) ?? "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--ink-3)]">Stage</dt>
                <dd>
                  {deals[0]?.stage ? (
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: `${deals[0].stage.color}18`, color: deals[0].stage.color }}
                    >
                      {deals[0].stage.name}
                    </span>
                  ) : (
                    <span className="text-[var(--ink-3)]">—</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--ink-3)]">Opt-in</dt>
                <dd>
                  {(() => {
                    const o = OPT_IN[contact.opt_in_status ?? "unknown"] ?? OPT_IN.unknown;
                    return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", o.cls)}>{o.label}</span>;
                  })()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--ink-3)]">Owner</dt>
                <dd className="truncate text-right text-[var(--ink)]">{assigneeId ? ownerName ?? "…" : "Unassigned"}</dd>
              </div>
            </dl>
          </div>

          {/* Tags */}
          <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[.07em] text-[var(--ink-3)]">
              <TagIcon className="h-3 w-3" />
              Tags
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tags.length === 0 ? (
                <div className="w-full rounded-lg border border-dashed border-[var(--line)] py-2 text-center text-[11px] text-slate-400">
                  No tags yet
                </div>
              ) : (
                tags.map((tag) => (
                  <span
                    key={tag.contact_tag_id}
                    className="rounded-full px-2.5 py-1 text-[10px] font-bold"
                    style={{
                      backgroundColor: `${tag.color}18`,
                      color: tag.color,
                    }}
                  >
                    {tag.name}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Active Deals */}
          <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[.07em] text-[var(--ink-3)]">
              <DollarSign className="h-3 w-3" />
              Active Deals
            </div>
            <div className="mt-2.5 space-y-2">
              {deals.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--line)] py-2 text-center text-[11px] text-slate-400">
                  No deals yet
                </div>
              ) : (
                deals.map((deal) => (
                  <div
                    key={deal.id}
                    className="rounded-xl bg-[var(--surface-2)] px-3 py-2.5"
                  >
                    <p className="text-sm font-semibold text-[var(--ink)]">
                      {deal.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-[var(--brand-deep)]">
                        {deal.currency ?? "$"}
                        {deal.value.toLocaleString()}
                      </span>
                      {deal.stage && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: `${deal.stage.color}18`,
                            color: deal.stage.color,
                          }}
                        >
                          {deal.stage.name}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-4">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[.07em] text-[var(--ink-3)]">
              <StickyNote className="h-3 w-3" />
              Notes
            </div>
            <div className="mt-2.5">
              <div className="flex gap-2">
                <textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Add a note..."
                  rows={2}
                  className="flex-1 resize-none rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink)] placeholder-slate-400 outline-none transition-colors focus:border-emerald-500/60 focus:bg-white focus:ring-2 focus:ring-emerald-500/10"
                />
                <Button
                  size="sm"
                  className="h-auto self-stretch bg-[var(--brand)] px-2.5 hover:brightness-95"
                  onClick={handleAddNote}
                  disabled={!newNote.trim() || addingNote}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="mt-2.5 space-y-2">
                {notes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border-l-2 border-[var(--brand-200)] bg-[var(--surface-2)] px-3 py-2.5"
                  >
                    <p className="whitespace-pre-wrap text-xs text-slate-600">
                      {note.note_text}
                    </p>
                    <p className="mt-1 text-[10px] font-medium text-slate-400">
                      {format(new Date(note.created_at), "MMM d, yyyy HH:mm")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Activity */}
          <div className="bg-[var(--surface)] px-4 py-4">
            <div className="text-[11.5px] font-semibold uppercase tracking-[.07em] text-[var(--ink-3)]">Activity</div>
            <div className="mt-2.5 space-y-2 text-[13px]">
              {activity.length === 0 ? (
                <p className="text-[12px] text-[var(--ink-3)]">No activity yet</p>
              ) : (
                activity.map((a, i) => (
                  <div key={i} className="flex justify-between gap-3">
                    <span className="shrink-0 text-[var(--ink-3)]">{format(new Date(a.at), "MMM dd")}</span>
                    <span className="text-right text-[var(--ink)]">{a.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
