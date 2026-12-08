'use client';

import { Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import { MessageTemplate } from '@/types';
import { Step1ChooseTemplate } from '@/components/broadcasts/step1-choose-template';
import { Step2SelectAudience } from '@/components/broadcasts/step2-select-audience';
import { Step3Personalize } from '@/components/broadcasts/step3-personalize';
import { Step4ScheduleSend } from '@/components/broadcasts/step4-schedule-send';
import { AgentSelection } from '@/components/broadcasts/agent-picker';
import { useBroadcastSending } from '@/hooks/use-broadcast-sending';
import { Check, Save, Loader2 } from 'lucide-react';
import {
  headerMediaFromAudienceFilter,
  parseHeaderMedia,
  templateNeedsHeaderMedia,
  type HeaderMedia,
} from '@/lib/broadcasts/header-media';
import { Button } from '@/components/ui/button';

const steps = [
  { label: 'Template', key: 'template' },
  { label: 'Audience', key: 'audience' },
  { label: 'Personalize', key: 'personalize' },
  { label: 'Send', key: 'send' },
] as const;

type RecencyFilterState = { preset?: '24h' | '7d' | '30d'; from?: string; to?: string };

type AudienceState = {
  type: 'all' | 'tags' | 'custom_field' | 'csv';
  tagIds?: string[];
  customField?: {
    fieldId: string;
    operator: 'is' | 'is_not' | 'contains';
    value: string;
  };
  csvContacts?: { phone: string; name?: string }[];
  excludeTagIds?: string[];
  createdWithin?: RecencyFilterState;
  lastSeenWithin?: RecencyFilterState;
};

type VariableState = Record<string, { type: 'static' | 'field' | 'custom_field'; value: string }>;

const AUTO_SAVE_DELAY = 1500;

// Inner component that uses useSearchParams — must be inside Suspense
function NewBroadcastWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { createAndSendBroadcast, isProcessing, progress } = useBroadcastSending();

  const [currentStep, setCurrentStep] = useState(0);
  const [template, setTemplate] = useState<MessageTemplate | null>(null);
  const [audience, setAudience] = useState<AudienceState>({ type: 'all' });
  const [variables, setVariables] = useState<VariableState>({});
  // Image / video for templates with a media header. `null` means "not chosen";
  // for templates made in this app, the sample media they were approved with is
  // offered as the default (see effectiveHeaderMedia).
  const [headerMediaChoice, setHeaderMediaChoice] = useState<HeaderMedia | null>(null);
  const [name, setName] = useState('');
  const [agentSelection, setAgentSelection] = useState<AgentSelection>({ agentType: null, agentId: null });

  const mediaKind = templateNeedsHeaderMedia(template?.header_type);
  const templateSample = mediaKind
    ? parseHeaderMedia({ type: mediaKind, url: template?.header_content })
    : null;
  const effectiveHeaderMedia: HeaderMedia | null = mediaKind
    ? (headerMediaChoice && headerMediaChoice.type === mediaKind ? headerMediaChoice : templateSample)
    : null;

  const [draftId, setDraftId] = useState<string | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isLoadingDraft, setIsLoadingDraft] = useState(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  // Load draft on mount if ?draft=<id> present
  useEffect(() => {
    const resumeId = searchParams.get('draft');
    if (!resumeId) return;

    setIsLoadingDraft(true);
    const supabase = createClient();

    supabase
      .from('broadcasts')
      .select('*')
      .eq('id', resumeId)
      .eq('status', 'draft')
      .single()
      .then(({ data, error }) => {
        if (!isMounted.current) return;
        setIsLoadingDraft(false);
        if (error || !data) {
          toast.error('Draft not found or already sent.');
          return;
        }

        setDraftId(data.id);
        setName(data.name ?? '');

        const af = (data.audience_filter as Record<string, unknown>) ?? {};
        const storedTemplate = af._template as MessageTemplate | null;
        const storedStep = typeof af._current_step === 'number' ? af._current_step : 0;

        if (storedTemplate) setTemplate(storedTemplate);
        setAudience({
          type: (af.type as AudienceState['type']) ?? 'all',
          tagIds: af.tagIds as string[] | undefined,
          customField: af.customField as AudienceState['customField'],
          csvContacts: af.csvContacts as AudienceState['csvContacts'],
          excludeTagIds: af.excludeTagIds as string[] | undefined,
          createdWithin: af.createdWithin as AudienceState['createdWithin'],
          lastSeenWithin: af.lastSeenWithin as AudienceState['lastSeenWithin'],
        });
        setVariables((data.template_variables as VariableState) ?? {});
        setHeaderMediaChoice(headerMediaFromAudienceFilter(af));
        setCurrentStep(storedStep);
        setAgentSelection({
          agentType: (data.agent_type as string | null) ?? null,
          agentId: (data.agent_id as string | null) ?? null,
        });

        toast.success('Draft resumed', {
          description: `"${data.name}" — pick up where you left off.`,
        });
      });
  }, [searchParams]);

  // Save draft (create or update)
  const saveDraft = useCallback(
    async (opts?: { showToast?: boolean }) => {
      if (!name.trim()) return null;
      if (isSavingDraft) return draftId;
      setIsSavingDraft(true);
      try {
        const res = await fetch('/api/broadcasts/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: draftId ?? undefined,
            name,
            template,
            audience,
            variables,
            current_step: currentStep,
            agent_type: agentSelection.agentType,
            agent_id: agentSelection.agentId,
            headerMedia: effectiveHeaderMedia,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Save failed');
        if (isMounted.current) {
          setDraftId(data.id);
          setLastSaved(new Date());
          if (opts?.showToast) {
            toast.success('Draft saved', { description: 'You can resume this broadcast anytime.' });
          }
        }
        return data.id as string;
      } catch (err) {
        if (isMounted.current && opts?.showToast) {
          toast.error(err instanceof Error ? err.message : 'Failed to save draft');
        }
        return null;
      } finally {
        if (isMounted.current) setIsSavingDraft(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftId, name, template, audience, variables, currentStep, agentSelection, effectiveHeaderMedia],
  );

  // Auto-save on state change
  useEffect(() => {
    if (!name.trim()) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => { saveDraft(); }, AUTO_SAVE_DELAY);
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, template, audience, variables, currentStep, agentSelection, effectiveHeaderMedia]);

  async function goToStep(next: number) {
    if (name.trim()) await saveDraft();
    setCurrentStep(next);
  }

  async function handleSend(scheduledAt?: Date) {
    if (!template) return;
    if (mediaKind && !effectiveHeaderMedia) {
      toast.error(`This template needs a header ${mediaKind}. Go back to Personalize and add one.`);
      return;
    }
    try {
      if (scheduledAt) {
        // Save as 'scheduled' status with a scheduled_at timestamp
        const res = await fetch('/api/broadcasts/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: draftId ?? undefined,
            name,
            template,
            audience: {
              type: audience.type,
              tagIds: audience.tagIds,
              customField: audience.customField,
              csvContacts: audience.csvContacts,
              excludeTagIds: audience.excludeTagIds,
              createdWithin: audience.createdWithin,
              lastSeenWithin: audience.lastSeenWithin,
            },
            variables,
            agentType: agentSelection.agentType,
            agentId: agentSelection.agentId,
            scheduledAt: scheduledAt.toISOString(),
            headerMedia: effectiveHeaderMedia,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Failed to schedule broadcast');
        toast.success('Broadcast scheduled!', {
          description: `Will send on ${scheduledAt.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`,
        });
        router.push('/broadcasts');
      } else {
        const broadcastId = await createAndSendBroadcast({
          name,
          template,
          audience: {
            type: audience.type,
            tagIds: audience.tagIds,
            customField: audience.customField,
            csvContacts: audience.csvContacts,
            excludeTagIds: audience.excludeTagIds,
            createdWithin: audience.createdWithin,
            lastSeenWithin: audience.lastSeenWithin,
          },
          variables,
          agentType: agentSelection.agentType,
          agentId: agentSelection.agentId,
          headerMedia: effectiveHeaderMedia,
        });
        if (draftId) {
          await fetch(`/api/broadcasts/draft?id=${draftId}`, { method: 'DELETE' });
        }
        router.push(`/broadcasts/${broadcastId}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Broadcast failed';
      console.error('Broadcast failed:', err);
      toast.error(message);
    }
  }

  async function handleSaveAndExit() {
    if (!name.trim()) {
      toast.error('Give the broadcast a name before saving.');
      return;
    }
    const id = await saveDraft({ showToast: true });
    if (id) router.push('/broadcasts');
  }

  if (isLoadingDraft) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" />
        <span className="ml-3 text-sm text-[color:var(--ink-2)]">Loading draft…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-8 px-4 pb-10 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--ink)]">
            {draftId ? 'Resume broadcast' : 'New broadcast'}
          </h1>
          <p className="mt-1 text-sm text-[color:var(--ink-2)]">
            {draftId
              ? 'Your draft has been restored. Continue from where you left off.'
              : 'Create and send a broadcast message to your contacts.'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {lastSaved && (
            <span className="hidden text-xs text-[color:var(--ink-3)] sm:block">
              Saved {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveAndExit}
            disabled={isSavingDraft || !name.trim()}
            className="disabled:opacity-40"
          >
            {isSavingDraft ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save draft
          </Button>
        </div>
      </div>

      {/* Step indicator */}
      <nav aria-label="Broadcast steps" className="flex items-center justify-between">
        {steps.map((step, index) => {
          const isActive = index === currentStep;
          const isCompleted = index < currentStep;
          return (
            <div key={step.key} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => { if (isCompleted) goToStep(index); }}
                  disabled={!isCompleted}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-all ${
                    isCompleted
                      ? 'cursor-pointer bg-[var(--brand)] !text-[#fff] hover:bg-[var(--brand-deep)]'
                      : isActive
                        ? 'border-2 border-[var(--brand)] bg-[var(--brand-50)] text-[color:var(--brand-deep)]'
                        : 'border border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink-3)]'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
                </button>
                <span
                  className={`hidden text-sm font-medium sm:block ${
                    isActive
                      ? 'text-[color:var(--ink)]'
                      : isCompleted
                        ? 'text-[color:var(--brand-deep)]'
                        : 'text-[color:var(--ink-3)]'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div className={`mx-4 h-px flex-1 ${index < currentStep ? 'bg-[var(--brand)]' : 'bg-[var(--line-strong)]'}`} />
              )}
            </div>
          );
        })}
      </nav>

      {/* Step Content */}
      <div
        className="relative min-h-[400px] transition-all duration-300 ease-in-out"
        style={{ opacity: isProcessing ? 0.6 : 1, pointerEvents: isProcessing ? 'none' : 'auto' }}
      >
        {currentStep === 0 && (
          <Step1ChooseTemplate
            selectedTemplate={template}
            onSelect={setTemplate}
            onNext={() => goToStep(1)}
            onBack={() => router.push('/broadcasts')}
          />
        )}
        {currentStep === 1 && (
          <Step2SelectAudience
            audience={audience}
            template={template}
            onUpdate={setAudience}
            onNext={() => goToStep(2)}
            onBack={() => goToStep(0)}
          />
        )}
        {currentStep === 2 && template && (
          <Step3Personalize
            template={template}
            variables={variables}
            onUpdate={setVariables}
            headerMedia={effectiveHeaderMedia}
            onHeaderMediaChange={setHeaderMediaChoice}
            onNext={() => goToStep(3)}
            onBack={() => goToStep(1)}
          />
        )}
        {currentStep === 3 && template && (
          <Step4ScheduleSend
            name={name}
            onNameChange={setName}
            template={template}
            variables={variables}
            headerMedia={effectiveHeaderMedia}
            audience={audience}
            agentSelection={agentSelection}
            onAgentSelectionChange={setAgentSelection}
            onSend={(scheduledAt) => handleSend(scheduledAt)}
            onSaveDraft={handleSaveAndExit}
            onBack={() => goToStep(2)}
            isProcessing={isProcessing}
            progress={progress}
          />
        )}
      </div>
    </div>
  );
}

// Outer page wraps the wizard in Suspense — required by Next.js 14
// whenever a client component calls useSearchParams()
export default function NewBroadcastPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand)]" />
        </div>
      }
    >
      <NewBroadcastWizard />
    </Suspense>
  );
}
