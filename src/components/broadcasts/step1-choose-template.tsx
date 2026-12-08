'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { notifyWhatsappError } from '@/lib/whatsapp/connect-toast';
import { useAuth } from '@/hooks/use-auth';
import { WaPhonePreview, normalizeTemplateButtons } from '@/components/settings/wa-phone-preview';
import { createClient } from '@/lib/supabase/client';
import { SENDABLE_TEMPLATE_STATUSES } from '@/lib/whatsapp/template-status';
import { MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, ArrowRight, RefreshCw, Plus, Search, Check } from 'lucide-react';

// Colours come straight from the theme variables (globals.css) so this step
// follows the app theme instead of the old dark slate classes.
const CATEGORY_STYLE: Record<string, string> = {
  Marketing: 'bg-[var(--brand-50)] text-[var(--brand-deep)] border-[var(--brand-200)]',
  Utility: 'bg-[#EAF2FB] text-[#1D4E89] border-[#C9DDF3]',
  Authentication: 'bg-[#FFF3E0] text-[#8A4B00] border-[#F6DDB2]',
};

const FILTERS = ['All', 'Marketing', 'Utility', 'Authentication'] as const;
type Filter = (typeof FILTERS)[number];

/** A template with no status is a legacy row and stays selectable. */
function isSendable(t: MessageTemplate): boolean {
  if (!t.status) return true;
  return (SENDABLE_TEMPLATE_STATUSES as string[]).includes(t.status);
}

function statusDot(t: MessageTemplate): string {
  if (!t.status || t.status === 'Approved') return 'bg-[var(--brand)]';
  if (t.status === 'Pending' || t.status === 'Draft') return 'bg-amber-500';
  if (t.status === 'Flagged') return 'bg-orange-500';
  return 'bg-red-500';
}

interface Step1Props {
  selectedTemplate: MessageTemplate | null;
  onSelect: (template: MessageTemplate) => void;
  onNext: () => void;
  onBack: () => void;
}

export function Step1ChooseTemplate({ selectedTemplate, onSelect, onNext, onBack }: Step1Props) {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');

  const { profile } = useAuth();
  const [syncing, setSyncing] = useState(false);

  const fetchTemplates = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data, error: fetchError } = await supabase
        .from('message_templates')
        .select('*')
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;
      setTemplates(data ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // Same call the Settings > Templates "Sync from Meta" button makes: pulls the
  // account's templates from WhatsApp Manager into this list, so a user who
  // already has approved templates never has to leave the campaign flow.
  async function handleSync() {
    setSyncing(true);
    try {
      const res = await fetch('/api/whatsapp/templates/sync', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Sync failed (HTTP ${res.status})`);
      toast.success(`Synced ${data.total ?? 0} template${data.total === 1 ? '' : 's'} from Meta`);
      await fetchTemplates();
    } catch (err) {
      notifyWhatsappError(err instanceof Error ? err.message : 'Failed to sync templates');
    } finally {
      setSyncing(false);
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (filter !== 'All' && t.category !== filter) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || (t.body_text ?? '').toLowerCase().includes(q);
    });
  }, [templates, query, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: templates.length };
    for (const t of templates) c[t.category] = (c[t.category] ?? 0) + 1;
    return c;
  }, [templates]);

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={handleSync} disabled={syncing} variant="outline" size="sm">
        {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        Sync from Meta
      </Button>
      <Link
        href="/settings?tab=templates"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 text-sm font-medium !text-[#fff] transition-colors hover:bg-[var(--brand-deep)]"
      >
        <Plus className="h-3.5 w-3.5" />
        Create template
      </Link>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 w-72 animate-pulse rounded-lg bg-[var(--line)]" />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl border border-[var(--line)] bg-[var(--surface-2)]" />
            ))}
          </div>
          <div className="hidden h-96 animate-pulse rounded-3xl bg-[var(--surface-2)] lg:block" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)]">
        <p className="text-sm text-red-600">{error}</p>
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); fetchTemplates(); }}>
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[color:var(--ink)]">Choose a template</h2>
          <p className="mt-1 text-sm text-[color:var(--ink-2)]">
            Pick an approved message template for this broadcast. Only approved templates can be sent.
          </p>
        </div>
        {templates.length > 0 && actions}
      </div>

      {templates.length === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-50)]">
            <FileText className="h-6 w-6 text-[var(--brand)]" />
          </div>
          <p className="text-base font-medium text-[color:var(--ink)]">No templates yet</p>
          <p className="mt-1 max-w-md text-sm text-[color:var(--ink-2)]">
            A campaign needs a template approved by WhatsApp. Create one, or pull the ones you already
            have in WhatsApp Manager.
          </p>
          <div className="mt-5">{actions}</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 space-y-4">
            {/* Search + category filter */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search templates"
                  aria-label="Search templates"
                  className="h-9 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] pl-9 pr-3 text-sm text-[color:var(--ink)] outline-none placeholder:text-[var(--ink-4)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-100)]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Template category">
                {FILTERS.map((f) => {
                  const active = filter === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(f)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--brand)] bg-[var(--brand)] !text-[#fff]'
                          : 'border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink-2)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {f}
                      <span className={active ? 'opacity-80' : 'text-[color:var(--ink-3)]'}>{counts[f] ?? 0}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center text-sm text-[color:var(--ink-2)]">
                No template matches your search.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {visible.map((template) => {
                  const isSelected = selectedTemplate?.id === template.id;
                  const sendable = isSendable(template);
                  const catStyle = CATEGORY_STYLE[template.category] ?? CATEGORY_STYLE.Utility;

                  return (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => sendable && onSelect(template)}
                      disabled={!sendable}
                      aria-pressed={isSelected}
                      title={sendable ? undefined : `Not sendable yet (status: ${template.status})`}
                      className={`group relative flex min-h-[148px] flex-col gap-3 rounded-xl border p-4 text-left transition-all ${
                        isSelected
                          ? 'border-[var(--brand)] bg-[var(--brand-50)] shadow-sm ring-2 ring-[var(--brand-100)]'
                          : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)] hover:shadow-sm'
                      } ${sendable ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-[color:var(--ink)]">
                          {template.name}
                        </h3>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${catStyle}`}
                        >
                          {template.category}
                        </span>
                      </div>
                      <p className="line-clamp-3 flex-1 text-[13px] leading-relaxed text-[color:var(--ink-2)]">
                        {template.body_text}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[color:var(--ink-3)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${statusDot(template)}`} />
                          {sendable ? (template.status ?? 'Approved') : `${template.status} · not sendable yet`}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          {(template.header_type === 'image' || template.header_type === 'video') && (
                            <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-medium text-[color:var(--ink-2)]">
                              {template.header_type === 'image' ? 'Image' : 'Video'}
                            </span>
                          )}
                          {template.language ?? 'en_US'}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand)] shadow">
                          <Check className="h-3.5 w-3.5 !text-[#fff]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Phone preview of the template that is selected */}
          <aside className="lg:sticky lg:top-4 lg:self-start">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-3)]">
                Live preview
              </p>
              <div className="rounded-2xl bg-gradient-to-b from-[#f4f9f6] to-[#e6efe9] px-3 py-6">
                <WaPhonePreview
                  businessName={profile?.business_name ?? profile?.full_name ?? 'Your Business'}
                  headerType={selectedTemplate?.header_type ?? ''}
                  headerContent={selectedTemplate?.header_content ?? ''}
                  body={selectedTemplate?.body_text ?? ''}
                  footer={selectedTemplate?.footer_text ?? ''}
                  buttons={normalizeTemplateButtons(selectedTemplate?.buttons)}
                  sampleValues={[]}
                />
              </div>
              <p className="mt-3 text-center text-xs text-[color:var(--ink-2)]">
                {selectedTemplate ? (
                  <>
                    Previewing <span className="font-medium text-[color:var(--ink)]">{selectedTemplate.name}</span>
                  </>
                ) : (
                  'Pick a template to preview it here.'
                )}
              </p>
            </div>
          </aside>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-[var(--line)] pt-5">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button
          onClick={onNext}
          disabled={!selectedTemplate}
          className="bg-[var(--brand)] !text-[#fff] hover:bg-[var(--brand-deep)] disabled:opacity-50"
        >
          Next
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
