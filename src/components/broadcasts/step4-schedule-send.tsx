'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ArrowLeft, Send, Loader2, Users, Save, Clock, Zap, Calendar } from 'lucide-react';
import { useBusiness } from '@/hooks/use-business';
import { useAuth } from '@/hooks/use-auth';
import { WaPhonePreview, normalizeTemplateButtons } from '@/components/settings/wa-phone-preview';
import { AgentPicker, type AgentSelection } from '@/components/broadcasts/agent-picker';
import type { HeaderMedia } from '@/lib/broadcasts/header-media';

interface AudienceConfig {
  type: string;
  tagIds?: string[];
  csvContacts?: { phone: string; name?: string }[];
}

interface Step4Props {
  /** Variable mapping from the Personalize step, used to render the preview. */
  variables?: Record<string, { type: string; value: string }>;
  /** Header image / video attached to every message, for media-header templates. */
  headerMedia?: HeaderMedia | null;
  name: string;
  onNameChange: (name: string) => void;
  template: MessageTemplate;
  audience: AudienceConfig;
  agentSelection: AgentSelection;
  onAgentSelectionChange: (next: AgentSelection) => void;
  onSend: (scheduledAt?: Date) => void;
  onSaveDraft?: () => void;
  onBack: () => void;
  isProcessing: boolean;
  progress: number;
}

export function Step4ScheduleSend({
  variables,
  headerMedia,
  name,
  onNameChange,
  template,
  audience,
  agentSelection,
  onAgentSelectionChange,
  onSend,
  onSaveDraft,
  onBack,
  isProcessing,
  progress,
}: Step4Props) {
  const { profile } = useAuth();
  // Sample customer used only for the preview
  const previewBody = (() => {
    const sample: Record<string, string> = {
      name: 'Rahul', phone: '+91 98765 43210', email: 'rahul@example.com', company: 'Acme',
    };
    return template.body_text.replace(/\{\{(\d+)\}\}/g, (whole, n: string) => {
      const v = variables?.[n];
      if (!v?.value) return whole;
      if (v.type === 'static') return v.value;
      if (v.type === 'field') return sample[v.value] ?? whole;
      return whole;
    });
  })();
  const [showConfirm, setShowConfirm] = useState(false);
  const { businessId } = useBusiness();
  const [estimatedReach, setEstimatedReach] = useState<number>(0);
  const [loadingReach, setLoadingReach] = useState(true);

  // Scheduling state
  const [sendMode, setSendMode] = useState<'now' | 'later'>('now');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [scheduleError, setScheduleError] = useState('');

  // Compute min datetime (now + 5 min, in local ISO format)
  const minDatetime = (() => {
    const d = new Date(Date.now() + 5 * 60 * 1000);
    // Format as "YYYY-MM-DDTHH:MM" for input min
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })();

  // Get default date/time (tomorrow at 9am)
  useEffect(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    setScheduledDate(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`);
    setScheduledTime('09:00');
  }, []);

  // Validate scheduled time
  useEffect(() => {
    if (sendMode !== 'later' || !scheduledDate || !scheduledTime) {
      setScheduleError('');
      return;
    }
    const chosen = new Date(`${scheduledDate}T${scheduledTime}`);
    const minTime = new Date(Date.now() + 5 * 60 * 1000);
    if (chosen < minTime) {
      setScheduleError('Scheduled time must be at least 5 minutes in the future.');
    } else {
      setScheduleError('');
    }
  }, [sendMode, scheduledDate, scheduledTime]);

  const getScheduledDate = (): Date | undefined => {
    if (sendMode !== 'later' || !scheduledDate || !scheduledTime) return undefined;
    return new Date(`${scheduledDate}T${scheduledTime}`);
  };

  const isScheduleValid = sendMode === 'now' || (!scheduleError && scheduledDate && scheduledTime);

  useEffect(() => {
    async function calculateReach() {
      setLoadingReach(true);
      try {
        const supabase = createClient();

        if (audience.type === 'all') {
          if (!businessId) { setEstimatedReach(0); return; }
          const { count } = await supabase
            .from('contacts')
            .select('*', { count: 'exact', head: true })
            .eq('business_id', businessId)
            .not('phone', 'ilike', 'web%');
          setEstimatedReach(count ?? 0);
        } else if (audience.type === 'tags' && audience.tagIds && audience.tagIds.length > 0) {
          const supabase = createClient();
          const { data: contactTags } = await supabase
            .from('contact_tags')
            .select('contact_id')
            .in('tag_id', audience.tagIds);
          const uniqueIds = new Set((contactTags ?? []).map((ct) => ct.contact_id));
          setEstimatedReach(uniqueIds.size);
        } else if (audience.type === 'csv' && audience.csvContacts) {
          setEstimatedReach(audience.csvContacts.length);
        } else {
          setEstimatedReach(0);
        }
      } finally {
        setLoadingReach(false);
      }
    }
    calculateReach();
  }, [audience, businessId]);

  const audienceLabel =
    audience.type === 'all'
      ? 'All Contacts'
      : audience.type === 'tags'
        ? `Tags (${audience.tagIds?.length ?? 0} selected)`
        : audience.type === 'csv'
          ? 'Uploaded file'
          : 'Custom';

  // Format scheduled time for display
  const scheduledDisplayTime = (() => {
    const d = getScheduledDate();
    if (!d) return null;
    return d.toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  const card = 'rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-sm';
  const label = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-3)]';
  const modeBtn = (active: boolean) =>
    `flex flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-all ${
      active
        ? 'border-[var(--brand)] bg-[var(--brand-50)] text-[color:var(--brand-deep)] ring-2 ring-[var(--brand-100)]'
        : 'border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink-2)] hover:bg-[var(--surface-2)]'
    }`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[color:var(--ink)]">Review and send</h2>
        <p className="mt-1 text-sm text-[color:var(--ink-2)]">
          Name your broadcast, check the details, and choose when it goes out.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {/* Broadcast name */}
          <section className={card}>
            <label htmlFor="broadcast-name" className={label}>
              Broadcast name
            </label>
            <Input
              id="broadcast-name"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="e.g. Summer sale announcement"
              aria-invalid={!name.trim()}
              className={`bg-[var(--surface)] text-[color:var(--ink)] placeholder:text-[var(--ink-4)] ${
                name.trim() ? 'border-[var(--line-strong)]' : 'border-amber-400 focus-visible:ring-amber-300/40'
              }`}
            />
            {!name.trim() && (
              <p className="mt-1.5 text-xs font-medium text-amber-700">
                Enter a name to enable Send. It is only visible to you.
              </p>
            )}
          </section>

          {/* Summary */}
          <section className={card}>
            <p className="mb-4 text-sm font-semibold text-[color:var(--ink)]">Summary</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs text-[color:var(--ink-3)]">Template</dt>
                <dd className="mt-0.5 truncate font-medium text-[color:var(--ink)]" title={template.name}>
                  {template.name}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[color:var(--ink-3)]">Audience</dt>
                <dd className="mt-0.5 truncate font-medium text-[color:var(--ink)]">{audienceLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-[color:var(--ink-3)]">Estimated reach</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-[color:var(--ink)]">
                  {loadingReach ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand)]" />
                  ) : (
                    <>
                      <Users className="h-3.5 w-3.5 text-[var(--brand)]" />
                      {estimatedReach.toLocaleString()}
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[color:var(--ink-3)]">Language</dt>
                <dd className="mt-0.5 font-medium text-[color:var(--ink)]">{template.language ?? 'en_US'}</dd>
              </div>
            </dl>
          </section>

          {/* When to send */}
          <section className={`${card} space-y-4`}>
            <p className="text-sm font-semibold text-[color:var(--ink)]">When to send</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setSendMode('now')} className={modeBtn(sendMode === 'now')}>
                <Zap className="h-4 w-4" />
                Send now
              </button>
              <button type="button" onClick={() => setSendMode('later')} className={modeBtn(sendMode === 'later')}>
                <Clock className="h-4 w-4" />
                Schedule for later
              </button>
            </div>

            {sendMode === 'later' && (
              <div className="space-y-4 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-4">
                <div className="flex items-center gap-2 text-sm text-[color:var(--ink-2)]">
                  <Calendar className="h-4 w-4 text-[var(--brand)]" />
                  Pick a date and time for the broadcast
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={label}>Date</label>
                    <Input
                      type="date"
                      value={scheduledDate}
                      min={minDatetime.split('T')[0]}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className={label}>Time</label>
                    <Input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink)]"
                    />
                  </div>
                </div>

                {scheduleError && <p className="text-xs text-red-600">{scheduleError}</p>}

                {!scheduleError && scheduledDisplayTime && (
                  <div className="flex items-center gap-2 rounded-lg bg-[var(--brand-50)] px-3 py-2 text-xs text-[color:var(--brand-deep)]">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Will be sent on <span className="font-semibold">{scheduledDisplayTime}</span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Which AI agent handles replies to this campaign */}
          <AgentPicker value={agentSelection} onChange={onAgentSelectionChange} />

          {/* Progress */}
          {isProcessing && (
            <div className="rounded-xl border border-[var(--brand-200)] bg-[var(--brand-50)] p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--brand)]" />
                  <p className="text-sm font-medium text-[color:var(--ink)]">
                    {sendMode === 'later' ? 'Scheduling broadcast…' : 'Sending broadcast…'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[color:var(--brand-deep)]">{progress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--brand-100)]">
                <div
                  className="h-1.5 rounded-full bg-[var(--brand)] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[color:var(--ink-2)]">
                Keep this tab open until it finishes.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-5">
            <Button variant="outline" onClick={onBack} disabled={isProcessing}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            <div className="flex items-center gap-2">
              {onSaveDraft && (
                <Button
                  variant="outline"
                  onClick={onSaveDraft}
                  disabled={!name.trim() || isProcessing}
                  className="disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  Save as draft
                </Button>
              )}

              <Dialog open={showConfirm} onOpenChange={setShowConfirm}>
                <DialogTrigger
                  render={
                    <Button
                      disabled={!name.trim() || isProcessing || !isScheduleValid}
                      className="bg-[var(--brand)] !text-[#fff] hover:bg-[var(--brand-deep)] disabled:opacity-50"
                    />
                  }
                >
                  {sendMode === 'later' ? (
                    <>
                      <Clock className="h-4 w-4" />
                      Schedule broadcast
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send broadcast
                    </>
                  )}
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>
                      {sendMode === 'later' ? 'Confirm scheduled broadcast' : 'Confirm broadcast'}
                    </DialogTitle>
                    <DialogDescription>
                      {sendMode === 'later' ? (
                        <>
                          Your broadcast will go to{' '}
                          <span className="font-medium text-[color:var(--ink)]">{estimatedReach.toLocaleString()}</span>{' '}
                          contacts using the{' '}
                          <span className="font-medium text-[color:var(--ink)]">{template.name}</span> template
                          {scheduledDisplayTime && (
                            <> on <span className="font-medium text-[color:var(--ink)]">{scheduledDisplayTime}</span></>
                          )}
                          . You can cancel it from the Broadcasts page before it sends.
                        </>
                      ) : (
                        <>
                          You are about to send this broadcast to{' '}
                          <span className="font-medium text-[color:var(--ink)]">{estimatedReach.toLocaleString()}</span>{' '}
                          contacts using the{' '}
                          <span className="font-medium text-[color:var(--ink)]">{template.name}</span> template.
                          This cannot be undone.
                        </>
                      )}
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setShowConfirm(false)}>
                      Cancel
                    </Button>
                    <Button
                      onClick={() => {
                        setShowConfirm(false);
                        onSend(getScheduledDate());
                      }}
                      className="bg-[var(--brand)] !text-[#fff] hover:bg-[var(--brand-deep)]"
                    >
                      {sendMode === 'later' ? (
                        <>
                          <Clock className="h-4 w-4" />
                          Confirm schedule
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Confirm and send
                        </>
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>

        {/* Phone preview: what the customer will see */}
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-3)]">
              Message preview
            </p>
            <div className="rounded-2xl bg-gradient-to-b from-[#f4f9f6] to-[#e6efe9] px-3 py-6">
              <WaPhonePreview
                businessName={profile?.business_name ?? profile?.full_name ?? 'Your Business'}
                headerType={template.header_type ?? ''}
                headerContent={headerMedia?.url ?? template.header_content ?? ''}
                body={previewBody}
                footer={template.footer_text ?? ''}
                buttons={normalizeTemplateButtons(template.buttons)}
                sampleValues={[]}
              />
            </div>
            <p className="mt-3 text-center text-xs text-[color:var(--ink-2)]">
              Shown with a sample customer. Every recipient gets their own details.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
