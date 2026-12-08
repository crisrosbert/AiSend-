'use client';

// Campaign detail: who got the message, who read it, who replied, who failed.
//
// This route used to hold a stale copy of the Campaigns list, so clicking a
// campaign only reloaded the list and there was no per-number view at all.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, Loader2, RefreshCw, Search } from 'lucide-react';
import type { Broadcast, BroadcastRecipient } from '@/types';
import { getBroadcastStatus } from '@/lib/broadcast-status';
import {
  countRecipients,
  explainFailure,
  matchesFilter,
  recipientsToCsv,
  type RecipientFilter,
} from '@/lib/broadcasts/recipient-summary';
import { ResendUnreadButton } from '@/components/broadcasts/resend-unread-button';
import { ResumeBroadcastButton } from '@/components/broadcasts/resume-broadcast-button';

const PAGE_SIZE = 1000;
const MAX_ROWS = 20000;
const POLL_MS = 15000;

type Row = BroadcastRecipient & { contact?: { name?: string | null; phone?: string | null } | null };

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-[var(--surface-2)] text-[color:var(--ink-2)] border-[var(--line-strong)]' },
  sent: { label: 'Sent', cls: 'bg-[#EAF2FB] text-[#1D4E89] border-[#C9DDF3]' },
  delivered: { label: 'Delivered', cls: 'bg-[var(--brand-50)] text-[color:var(--brand-deep)] border-[var(--brand-200)]' },
  read: { label: 'Read', cls: 'bg-[var(--brand-100)] text-[color:var(--brand-deep)] border-[var(--brand-200)]' },
  replied: { label: 'Replied', cls: 'bg-[#F1EAFB] text-[#5B2A99] border-[#DCCBF3]' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 border-red-200' },
};

function fmt(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [broadcast, setBroadcast] = useState<Broadcast | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState<RecipientFilter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(
    async (quiet = false) => {
      if (!id) return;
      if (quiet) setRefreshing(true);
      try {
        const supabase = createClient();
        const { data: bc, error: bcErr } = await supabase.from('broadcasts').select('*').eq('id', id).maybeSingle();
        if (bcErr) throw bcErr;
        if (!bc) {
          setMissing(true);
          return;
        }
        setBroadcast(bc as Broadcast);

        const all: Row[] = [];
        for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
          const { data, error } = await supabase
            .from('broadcast_recipients')
            .select('*, contact:contacts(name, phone)')
            .eq('broadcast_id', id)
            .order('created_at', { ascending: true })
            .range(from, from + PAGE_SIZE - 1);
          if (error) throw error;
          all.push(...((data ?? []) as unknown as Row[]));
          if (!data || data.length < PAGE_SIZE) break;
        }
        setRows(all);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not load this campaign');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => countRecipients(rows), [rows]);

  // Keep the numbers fresh while WhatsApp is still reporting back.
  const live = !!broadcast && (broadcast.status === 'sending' || counts.pending > 0 || counts.inTransit > 0);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [live, load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesFilter(r.status, filter)) return false;
      if (!q) return true;
      return (r.contact?.name ?? '').toLowerCase().includes(q) || (r.contact?.phone ?? '').toLowerCase().includes(q);
    });
  }, [rows, filter, query]);

  function exportCsv() {
    const csv = recipientsToCsv(
      visible.map((r) => ({
        name: r.contact?.name ?? null,
        phone: r.contact?.phone ?? null,
        status: r.status,
        sent_at: r.sent_at,
        delivered_at: r.delivered_at,
        read_at: r.read_at,
        replied_at: r.replied_at,
        error_message: r.error_message,
      })),
    );
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(broadcast?.name ?? 'campaign').replace(/[^a-z0-9-_]+/gi, '_')}-${filter}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1320px] px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" />
        </div>
      </div>
    );
  }

  if (missing || !broadcast) {
    return (
      <div className="mx-auto w-full max-w-[1320px] px-4 py-10 sm:px-6 lg:px-10">
        <Link href="/broadcasts" className="inline-flex items-center gap-1.5 text-sm text-[color:var(--ink-2)] hover:text-[color:var(--ink)]">
          <ArrowLeft className="h-4 w-4" /> Campaigns
        </Link>
        <div className="mt-6 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-10 text-center text-sm text-[color:var(--ink-2)]">
          This campaign was not found. It may have been deleted.
        </div>
      </div>
    );
  }

  const bStatus = getBroadcastStatus(broadcast.status);
  const stats: { key: RecipientFilter; label: string; value: number; hint?: string }[] = [
    { key: 'all', label: 'Recipients', value: counts.total },
    { key: 'delivered', label: 'Delivered', value: counts.delivered },
    { key: 'read', label: 'Read', value: counts.read },
    { key: 'replied', label: 'Replied', value: counts.replied },
    { key: 'failed', label: 'Failed', value: counts.failed },
  ];
  const tabs: { key: RecipientFilter; label: string; value: number }[] = [
    { key: 'all', label: 'All', value: counts.total },
    { key: 'delivered', label: 'Delivered', value: counts.delivered },
    { key: 'read', label: 'Read', value: counts.read },
    { key: 'replied', label: 'Replied', value: counts.replied },
    { key: 'failed', label: 'Failed', value: counts.failed },
    { key: 'pending', label: 'Not delivered yet', value: counts.pending + counts.inTransit },
  ];
  const pct = (n: number) => (counts.total > 0 ? Math.round((n / counts.total) * 100) : 0);
  const unread = Math.max(0, counts.delivered - counts.read) + counts.inTransit;

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 pb-10 pt-2 sm:px-6 lg:px-10">
      <div className="space-y-3">
        <Link href="/broadcasts" className="inline-flex items-center gap-1.5 text-sm text-[color:var(--ink-2)] hover:text-[color:var(--ink)]">
          <ArrowLeft className="h-4 w-4" /> Campaigns
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-[color:var(--ink)]">{broadcast.name}</h1>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${bStatus.classes}`}>
                {bStatus.label}
              </span>
            </div>
            <p className="mt-1 text-sm text-[color:var(--ink-2)]">
              Template <span className="font-medium text-[color:var(--ink)]">{broadcast.template_name}</span>
              {' · '}
              {broadcast.template_language ?? 'en_US'}
              {' · '}
              {fmt(broadcast.created_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ResumeBroadcastButton broadcastId={broadcast.id} onFinished={() => void load(true)} />
            {unread > 0 && <ResendUnreadButton broadcast={broadcast} unreadCount={unread} />}
            <Button variant="outline" size="sm" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Headline numbers: click one to filter the list below */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => {
          const active = filter === s.key;
          const danger = s.key === 'failed' && s.value > 0;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setFilter(s.key)}
              aria-pressed={active}
              className={`rounded-xl border p-4 text-left transition-all ${
                active
                  ? 'border-[var(--brand)] bg-[var(--brand-50)] ring-2 ring-[var(--brand-100)]'
                  : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)] hover:shadow-sm'
              }`}
            >
              <p className="text-xs font-medium text-[color:var(--ink-3)]">{s.label}</p>
              <p className={`mt-1 text-2xl font-semibold tabular-nums ${danger ? 'text-red-600' : 'text-[color:var(--ink)]'}`}>
                {s.value.toLocaleString()}
              </p>
              {s.key !== 'all' && (
                <p className="mt-0.5 text-xs text-[color:var(--ink-3)]">{pct(s.value)}% of {counts.total.toLocaleString()}</p>
              )}
            </button>
          );
        })}
      </div>

      {(counts.pending > 0 || counts.inTransit > 0) && (
        <p className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs leading-relaxed text-[color:var(--ink-2)]">
          {counts.inTransit > 0 && <>{counts.inTransit} message{counts.inTransit === 1 ? '' : 's'} accepted by WhatsApp but not confirmed delivered yet. This updates by itself. </>}
          {counts.pending > 0 && <>{counts.pending} not sent yet.</>}
        </p>
      )}

      {/* Filters + search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Recipient status">
          {tabs.map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.key)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] !text-[#fff]'
                    : 'border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink-2)] hover:bg-[var(--surface-2)]'
                }`}
              >
                {t.label}
                <span className={active ? 'opacity-80' : 'text-[color:var(--ink-3)]'}>{t.value}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or number"
              aria-label="Search recipients"
              className="h-9 w-56 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-sm text-[color:var(--ink)] outline-none placeholder:text-[var(--ink-4)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-100)]"
            />
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={visible.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </Button>
        </div>
      </div>

      {/* Per-number table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-left text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-3)]">
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Number</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Delivered</th>
                <th className="px-4 py-3">Read</th>
                <th className="px-4 py-3">Replied</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-[color:var(--ink-2)]">
                    {rows.length === 0 ? 'No recipients were recorded for this campaign.' : 'No one matches this filter.'}
                  </td>
                </tr>
              ) : (
                visible.map((r) => {
                  const st = STATUS_STYLE[r.status] ?? STATUS_STYLE.pending;
                  return (
                    <tr key={r.id} className="border-b border-[var(--line)] last:border-0 align-top">
                      <td className="px-4 py-3 font-medium text-[color:var(--ink)]">{r.contact?.name?.trim() || 'Unknown'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[color:var(--ink-2)]">{r.contact?.phone ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.label}</span>
                        {r.status === 'failed' && (
                          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-red-700">{explainFailure(r.error_message)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[color:var(--ink-2)]">{fmt(r.delivered_at)}</td>
                      <td className="px-4 py-3 text-xs text-[color:var(--ink-2)]">{fmt(r.read_at)}</td>
                      <td className="px-4 py-3 text-xs text-[color:var(--ink-2)]">{fmt(r.replied_at)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-[color:var(--ink-3)]">
        Read and reply times appear only for people who have read receipts on. Someone can read a message and still
        show as Delivered.
      </p>
    </div>
  );
}
