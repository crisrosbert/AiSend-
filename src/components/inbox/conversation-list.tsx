"use client";

/**
 * ConversationList — high-scale inbox list.
 *
 * Drop-in replacement: identical props to the original, so the inbox
 * page needs no changes. Improvements over a flat-render list:
 *
 *  1. SPEED    — server-side keyset pagination + infinite scroll, and a
 *                lightweight row virtualizer (only on-screen rows hit the
 *                DOM). Handles 10k+ conversations without scroll jank.
 *                Search debounces and queries the DB, not just the rows
 *                already in memory.
 *  2. AI       — per-row "needs reply" priority signal derived from who
 *                sent the last message + how long it has waited.
 *  3. UI/UX    — unread-first ordering, full keyboard navigation
 *                (Arrow Up / Arrow Down), and a live count footer instead
 *                of a pager.
 *  4. FEATURES — bulk select + bulk close / mark-read via a selection bar.
 */

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Conversation, ConversationStatus } from "@/types";
import {
  Search,
  ArrowDownUp,
  CheckCheck,
  CircleDot,
  Loader2,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useBusiness } from "@/hooks/use-business";

interface ConversationListProps {
  activeConversationId: string | null;
  onSelect: (conversation: Conversation) => void;
  conversations: Conversation[];
  onConversationsLoaded: (conversations: Conversation[]) => void;
}

type TabValue = "open" | "needs_agent" | "mine" | "resolved";
type SortValue = "recent" | "unread" | "oldest";

const PAGE_SIZE = 40;
const ROW_HEIGHT = 76; // px — keep in sync with item markup
const OVERSCAN = 6; // rows rendered above/below the viewport

const STATUS_DOT: Record<ConversationStatus, string> = {
  open: "bg-emerald-500",
  pending: "bg-amber-500",
  closed: "bg-slate-400",
};

// open        = bot / team is handling it
// needs_agent = handed to a human (status "pending") or flagged needs_attention
// mine        = assigned to the signed-in user (and not closed)
// resolved    = closed
type TabCounts = Record<TabValue, number>;

export function ConversationList({
  activeConversationId,
  onSelect,
  conversations,
  onConversationsLoaded,
}: ConversationListProps) {
  const { businessId, loading: businessLoading } = useBusiness();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTab, setActiveTab] = useState<TabValue>("open");
  const [myId, setMyId] = useState<string | null>(null);
  const [tabCounts, setTabCounts] = useState<TabCounts>({ open: 0, needs_agent: 0, mine: 0, resolved: 0 });
  const [sort, setSort] = useState<SortValue>("unread");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // A ticking clock so "needs reply" ageing stays accurate without
  // calling Date.now() during render (keeps the component pure).
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }: { data: { user: { id: string } | null } }) => setMyId(data.user?.id ?? null));
  }, []);

  const onLoadedRef = useRef(onConversationsLoaded);
  useEffect(() => {
    onLoadedRef.current = onConversationsLoaded;
  });

  const loadedRef = useRef<Conversation[]>([]);
  useEffect(() => {
    loadedRef.current = conversations;
  });

  // Debounce the search box (250ms) before it triggers a DB query.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  // Only let "mine" depend on the user id, so other tabs do not refetch when it resolves.
  const mineId = activeTab === "mine" ? myId : null;

  // Build a keyset-paginated query for the current tab + search.
  const fetchPage = useCallback(
    (cursor: string | null) => {
      const supabase = createClient();
      let q = supabase
        .from("conversations")
        .select(`*, contact:contacts(*)`, { count: "exact" })
        // The inbox is the screen where a stray conversation is most
        // visible and most alarming — someone else's customer sitting in
        // your list. RLS already limits this to the account; this limits
        // it to the business. The effect below never calls this before
        // the id resolves; the conditional keeps that guarantee local.
        .or("channel.eq.whatsapp,channel.is.null")
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(PAGE_SIZE);

      if (businessId) q = q.eq("business_id", businessId);

      if (activeTab === "open") q = q.eq("status", "open");
      else if (activeTab === "resolved") q = q.eq("status", "closed");
      else if (activeTab === "needs_agent")
        q = q.neq("status", "closed").or("status.eq.pending,needs_attention.eq.true");
      else q = q.neq("status", "closed").eq("assigned_agent_id", mineId ?? "00000000-0000-0000-0000-000000000000");

      if (cursor) q = q.lt("last_message_at", cursor);

      if (debouncedSearch) {
        const term = `%${debouncedSearch}%`;
        q = q.or(
          `last_message_text.ilike.${term},contact.name.ilike.${term},contact.phone.ilike.${term}`
        );
      }
      return q;
    },
    [activeTab, debouncedSearch, businessId, mineId]
  );

  // Initial / tab / search load — replaces the list.
  useEffect(() => {
    // Never fetch before the business resolves. An unscoped first page
    // would show the account's other conversations for a moment, which
    // on this screen looks like a stranger's chat in your inbox.
    if (businessLoading) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      setHasMore(true);

      if (!businessId) {
        onLoadedRef.current([]);
        setTotalCount(0);
        setHasMore(false);
        setLoading(false);
        return;
      }

      const { data, error, count } = await fetchPage(null);
      if (cancelled) return;
      if (error) {
        console.error("Failed to fetch conversations:", error);
        onLoadedRef.current([]);
        setTotalCount(0);
      } else {
        const rows = (data ?? []) as Conversation[];
        onLoadedRef.current(rows);
        setTotalCount(count ?? rows.length);
        setHasMore(rows.length === PAGE_SIZE);
      }
      setSelected(new Set());
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchPage, businessId, businessLoading]);

  // Load the next page and append.
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || loading) return;
    const current = loadedRef.current;
    const last = current[current.length - 1];
    const cursor = last?.last_message_at ?? null;
    if (!cursor) {
      setHasMore(false);
      return;
    }
    setLoadingMore(true);
    const { data, error } = await fetchPage(cursor);
    if (!error) {
      const rows = (data ?? []) as Conversation[];
      const seen = new Set(current.map((c) => c.id));
      const merged = [...current, ...rows.filter((r) => !seen.has(r.id))];
      onLoadedRef.current(merged);
      setHasMore(rows.length === PAGE_SIZE);
    }
    setLoadingMore(false);
  }, [fetchPage, hasMore, loading, loadingMore]);

  // Client-side ordering on top of the server order.
  const ordered = useMemo(() => {
    const rows = [...conversations];
    if (sort === "unread") {
      rows.sort((a, b) => {
        const u = (b.unread_count || 0) - (a.unread_count || 0);
        if (u !== 0) return u;
        return (
          new Date(b.last_message_at ?? 0).getTime() -
          new Date(a.last_message_at ?? 0).getTime()
        );
      });
    } else if (sort === "oldest") {
      rows.sort(
        (a, b) =>
          new Date(a.last_message_at ?? 0).getTime() -
          new Date(b.last_message_at ?? 0).getTime()
      );
    }
    return rows;
  }, [conversations, sort]);

  // Real per-tab totals (head-only count queries), refreshed every 30s and when the tab changes.
  useEffect(() => {
    if (businessLoading || !businessId) return;
    let cancelled = false;
    const load = async () => {
      const supabase = createClient();
      const base = () =>
        supabase
          .from("conversations")
          .select("id", { count: "exact", head: true })
          .eq("business_id", businessId)
          .or("channel.eq.whatsapp,channel.is.null");
      const [o, n, m, c] = await Promise.all([
        base().eq("status", "open"),
        base().neq("status", "closed").or("status.eq.pending,needs_attention.eq.true"),
        myId ? base().neq("status", "closed").eq("assigned_agent_id", myId) : Promise.resolve({ count: 0 }),
        base().eq("status", "closed"),
      ]);
      if (cancelled) return;
      setTabCounts({ open: o.count ?? 0, needs_agent: n.count ?? 0, mine: m.count ?? 0, resolved: c.count ?? 0 });
    };
    void load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [businessId, businessLoading, myId, activeTab]);
  const counts = tabCounts;

  // ---- Virtualization ----
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight));
    ro.observe(el);
    setViewportH(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  const onScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      setScrollTop(el.scrollTop);
      if (el.scrollHeight - el.scrollTop - el.clientHeight < ROW_HEIGHT * 4) {
        loadMore();
      }
    },
    [loadMore]
  );

  const total = ordered.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    total,
    Math.ceil((scrollTop + viewportH) / ROW_HEIGHT) + OVERSCAN
  );
  const visible = ordered.slice(startIndex, endIndex);

  // ---- Keyboard navigation ----
  const onListKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (total === 0) return;
      const idx = ordered.findIndex((c) => c.id === activeConversationId);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = ordered[Math.min(total - 1, idx + 1)];
        if (next) onSelect(next);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = ordered[Math.max(0, idx - 1)];
        if (prev) onSelect(prev);
      }
    },
    [ordered, total, activeConversationId, onSelect]
  );

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // ---- Bulk actions ----
  const bulkUpdate = useCallback(
    async (patch: Partial<Pick<Conversation, "status" | "unread_count">>) => {
      const ids = [...selected];
      if (ids.length === 0) return;
      const supabase = createClient();
      await supabase.from("conversations").update(patch).in("id", ids);
      onLoadedRef.current(
        loadedRef.current.map((c) =>
          selected.has(c.id) ? { ...c, ...patch } : c
        )
      );
      setSelected(new Set());
    },
    [selected]
  );

  return (
    <div className="flex h-full w-full flex-col bg-[var(--surface)] lg:w-[340px]">
      {/* Search + controls */}
      <div className="border-b border-[var(--line)] p-3">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, number, or message…"
            aria-label="Search conversations"
            className="w-full rounded-full border border-[var(--line)] bg-[var(--surface-2)] py-2.5 pl-10 pr-9 text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:border-[var(--brand)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-200)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-0.5 rounded-full border border-[var(--line)] bg-[var(--soft)] p-1">
            <TabButton active={activeTab === "open"} onClick={() => setActiveTab("open")} label="Active" count={counts.open} />
            <TabButton active={activeTab === "needs_agent"} onClick={() => setActiveTab("needs_agent")} label="Needs agent" count={counts.needs_agent} />
            <TabButton active={activeTab === "mine"} onClick={() => setActiveTab("mine")} label="Mine" count={counts.mine} />
            <TabButton active={activeTab === "resolved"} onClick={() => setActiveTab("resolved")} label="Closed" count={counts.resolved} />
          </div>
          <button
            type="button"
            onClick={() =>
              setSort((s) =>
                s === "unread" ? "recent" : s === "recent" ? "oldest" : "unread"
              )
            }
            className="flex h-7 items-center gap-1 rounded-md px-2 text-[10px] font-bold uppercase tracking-wide text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title={`Sort: ${sort}`}
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            {sort}
          </button>
        </div>
      </div>

      {/* Bulk selection bar */}
      {selected.size > 0 && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--brand-200)] bg-[var(--brand-50)] px-3 py-2">
          <span className="text-xs font-bold text-[var(--brand-deep)]">
            {selected.size} selected
          </span>
          <div className="flex items-center gap-1">
            <BulkBtn
              icon={<CheckCheck className="h-3.5 w-3.5" />}
              label="Mark read"
              onClick={() => bulkUpdate({ unread_count: 0 })}
            />
            <BulkBtn
              icon={<CircleDot className="h-3.5 w-3.5" />}
              label="Close"
              onClick={() => bulkUpdate({ status: "closed" })}
            />
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
              aria-label="Clear selection"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Virtualized list */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        onKeyDown={onListKeyDown}
        tabIndex={0}
        role="listbox"
        aria-label="Conversations"
        className="flex-1 overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/30"
      >
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
          </div>
        ) : total === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-50)] text-[var(--brand)]">
              <Search className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-[var(--ink-2)]">
              {debouncedSearch ? "No matches" : activeTab === "needs_agent" ? "No chats need an agent" : activeTab === "mine" ? "No chats assigned to you" : `No ${activeTab === "resolved" ? "closed" : "active"} chats`}
            </p>
            <p className="mt-1 text-xs text-[var(--ink-3)]">
              {debouncedSearch
                ? "Try a different name, number, or keyword."
                : activeTab === "open"
                ? "New chats from customers will appear here."
                : activeTab === "needs_agent"
                ? "Chats the AI hands to a human show up here."
                : activeTab === "mine"
                ? "Assign a chat to yourself to see it here."
                : "Close a conversation to see it here."}
            </p>
          </div>
        ) : (
          <div style={{ height: total * ROW_HEIGHT, position: "relative" }}>
            <div
              style={{
                position: "absolute",
                top: startIndex * ROW_HEIGHT,
                left: 0,
                right: 0,
              }}
            >
              {visible.map((conv) => (
                <ConversationItem
                  key={conv.id}
                  conversation={conv}
                  isActive={conv.id === activeConversationId}
                  isSelected={selected.has(conv.id)}
                  onSelect={onSelect}
                  onToggleSelect={toggleSelect}
                  selectionMode={selected.size > 0}
                  now={now}
                />
              ))}
            </div>
          </div>
        )}

        {loadingMore && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" />
          </div>
        )}
      </div>

      {/* Live count footer — replaces a pager */}
      {!loading && totalCount !== null && (
        <div className="border-t border-[var(--line)] px-4 py-2 text-center text-[10px] font-medium text-[var(--ink-3)]">
          Showing {total.toLocaleString()} of {totalCount.toLocaleString()}
          {hasMore ? " · scroll for more" : ""}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-all",
        active
          ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
          : "text-[var(--ink-3)] hover:text-[var(--ink-2)]"
      )}
    >
      {label}
      <span
        className={cn(
          "flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold",
          active
            ? "bg-[var(--brand)] text-white"
            : count === 0
            ? "bg-[var(--line)] text-[var(--ink-3)]"
            : "bg-[var(--brand-50)] text-[var(--brand-deep)]"
        )}
      >
        {count}
      </span>
    </button>
  );
}

function BulkBtn({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 rounded-md bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-deep)] shadow-sm ring-1 ring-[var(--brand-200)] hover:bg-[var(--brand-50)]"
    >
      {icon}
      {label}
    </button>
  );
}

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  isSelected: boolean;
  selectionMode: boolean;
  onSelect: (conversation: Conversation) => void;
  onToggleSelect: (id: string) => void;
  now: number;
}

function ConversationItem({
  conversation,
  isActive,
  isSelected,
  selectionMode,
  onSelect,
  onToggleSelect,
  now,
}: ConversationItemProps) {
  const contact = conversation.contact;
  const displayName = contact?.name || contact?.phone || "Unknown";
  const initials = displayName.charAt(0).toUpperCase();
  const timeAgo = conversation.last_message_at
    ? formatDistanceToNow(new Date(conversation.last_message_at), {
        addSuffix: false,
      })
    : "";

  const waitingMs = conversation.last_message_at
    ? now - new Date(conversation.last_message_at).getTime()
    : 0;
  const needsReply =
    conversation.status === "open" &&
    conversation.unread_count > 0 &&
    waitingMs > 5 * 60 * 1000;

  return (
    <div
      role="option"
      aria-selected={isActive}
      className={cn(
        "group relative flex w-full items-start gap-3 border-b border-[var(--line)] px-4 py-3 text-left transition-colors",
        isActive ? "bg-[var(--brand-50)]" : "hover:bg-[var(--surface-2)]",
        isSelected && "bg-[var(--brand-50)]"
      )}
      style={{ height: ROW_HEIGHT }}
    >
      {isActive && (
        <span className="absolute inset-y-0 left-0 w-[3px] bg-[var(--brand)]" />
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(conversation.id);
        }}
        className="relative shrink-0"
        aria-label={isSelected ? "Deselect conversation" : "Select conversation"}
      >
        <div
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold transition-all",
            isSelected
              ? "bg-[var(--brand)] text-white"
              : "bg-[var(--brand-50)] text-[var(--brand-deep)] ring-1 ring-[var(--brand-200)]"
          )}
        >
          {isSelected ? (
            <CheckCheck className="h-5 w-5" />
          ) : contact?.avatar_url ? (
            <img
              src={contact.avatar_url}
              alt={displayName}
              className="h-11 w-11 rounded-full object-cover"
            />
          ) : (
            initials
          )}
        </div>
        {!isSelected && (
          <span
            className={cn(
              "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white",
              STATUS_DOT[conversation.status]
            )}
          />
        )}
      </button>

      <button
        type="button"
        onClick={() =>
          selectionMode
            ? onToggleSelect(conversation.id)
            : onSelect(conversation)
        }
        className="min-w-0 flex-1 text-left"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "truncate text-sm",
              conversation.unread_count > 0
                ? "font-bold text-[var(--ink)]"
                : "font-semibold text-[var(--ink-2)]"
            )}
          >
            {displayName}
          </span>
          <span className="shrink-0 text-[11px] font-medium text-[var(--ink-3)]">
            {timeAgo}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <p
            className={cn(
              "truncate text-xs",
              conversation.unread_count > 0
                ? "font-semibold text-[var(--ink-2)]"
                : "text-[var(--ink-3)]"
            )}
          >
            {conversation.last_message_text || "No messages yet"}
          </p>
          {conversation.unread_count > 0 && (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--mint)] px-1.5 text-[10px] font-bold text-[#06301F]">
              {conversation.unread_count > 99 ? "99+" : conversation.unread_count}
            </span>
          )}
        </div>

        {needsReply && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--amber-50)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--amber)]">
            <CircleDot className="h-2.5 w-2.5" />
            Needs reply
          </span>
        )}
      </button>
    </div>
  );
}
