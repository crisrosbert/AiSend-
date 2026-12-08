'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Contact, CustomField, MessageTemplate } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ImageIcon,
  Loader2,
  Sparkles,
  Tag,
  Trash2,
  Type,
  Upload,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { WaPhonePreview, normalizeTemplateButtons } from '@/components/settings/wa-phone-preview';
import { templateNeedsHeaderMedia, type HeaderMedia } from '@/lib/broadcasts/header-media';

type VariableType = 'static' | 'field' | 'custom_field';

interface VariableMapping {
  type: VariableType;
  value: string;
}

interface Step3Props {
  template: MessageTemplate;
  variables: Record<string, VariableMapping>;
  onUpdate: (variables: Record<string, VariableMapping>) => void;
  /** Image / video sent in the header of every message (media-header templates). */
  headerMedia: HeaderMedia | null;
  onHeaderMediaChange: (media: HeaderMedia | null) => void;
  onNext: () => void;
  onBack: () => void;
}

const contactFields = [
  { value: 'name', label: 'Contact Name' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'email', label: 'Email Address' },
  { value: 'company', label: 'Company' },
];

const TYPE_OPTIONS: { value: VariableType; label: string; icon: typeof Type }[] = [
  { value: 'static', label: 'Static', icon: Type },
  { value: 'field', label: 'Contact Field', icon: User },
  { value: 'custom_field', label: 'Custom Field', icon: Tag },
];

const SAMPLE_CONTACT: Contact = {
  id: 'sample',
  user_id: '',
  name: 'John Doe',
  phone: '+1234567890',
  email: 'john@example.com',
  company: 'Acme Corp',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export function Step3Personalize({
  template,
  variables,
  onUpdate,
  headerMedia,
  onHeaderMediaChange,
  onNext,
  onBack,
}: Step3Props) {
  const { profile, user } = useAuth();
  const mediaKind = templateNeedsHeaderMedia(template.header_type);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [loadingFields, setLoadingFields] = useState(true);
  const [firstContact, setFirstContact] = useState<Contact | null>(null);
  const [firstContactCustomValues, setFirstContactCustomValues] = useState<
    Map<string, string>
  >(new Map());
  const [loadingPreview, setLoadingPreview] = useState(true);

  // Load user's custom fields + a representative contact for the
  // live preview. Fall back to sample data if no contacts exist yet.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const [fieldsRes, contactRes] = await Promise.all([
        supabase.from('custom_fields').select('*').order('field_name'),
        supabase
          .from('contacts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (cancelled) return;

      setCustomFields(fieldsRes.data ?? []);
      setLoadingFields(false);

      const contact = contactRes.data ?? null;
      setFirstContact(contact);

      if (contact) {
        const { data: customVals } = await supabase
          .from('contact_custom_values')
          .select('custom_field_id, value')
          .eq('contact_id', contact.id);
        if (!cancelled) {
          const map = new Map<string, string>();
          for (const row of customVals ?? []) {
            map.set(row.custom_field_id, row.value ?? '');
          }
          setFirstContactCustomValues(map);
        }
      }
      setLoadingPreview(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const placeholders = useMemo(() => {
    const matches = template.body_text.match(/\{\{(\d+)\}\}/g);
    if (!matches) return [];
    return [...new Set(matches)].sort();
  }, [template.body_text]);

  /**
   * A placeholder is "unmapped" if the user hasn't picked either a
   * static value or a field/custom-field source. Blocks Next until
   * every placeholder has something — otherwise the broadcast would
   * ship with empty strings and confuse recipients.
   */
  const unmappedKeys = useMemo(() => {
    const missing: string[] = [];
    for (const placeholder of placeholders) {
      const key = placeholder.replace(/^\{\{|\}\}$/g, '');
      const mapping = variables[key];
      if (!mapping || !mapping.value?.trim()) {
        missing.push(placeholder);
      }
    }
    return missing;
  }, [placeholders, variables]);

  function updateVariable(key: string, patch: Partial<VariableMapping>) {
    const current = variables[key] ?? { type: 'static' as VariableType, value: '' };
    onUpdate({
      ...variables,
      [key]: { ...current, ...patch },
    });
  }

  // Meta takes JPEG/PNG up to 5 MB for an image header and MP4/3GP up to 16 MB
  // for a video header, so reject anything else here, before the send.
  async function handleMediaFile(file: File) {
    if (!mediaKind || !user) return;
    const isImage = mediaKind === 'image';
    if (isImage && !/^image\/(jpeg|png)$/.test(file.type)) {
      toast.error('Use a JPEG or PNG image.');
      return;
    }
    if (!isImage && !/^video\/(mp4|3gpp)$/.test(file.type)) {
      toast.error('Use an MP4 or 3GP video.');
      return;
    }
    const maxMb = isImage ? 5 : 16;
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${maxMb} MB.`);
      return;
    }
    setMediaUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || (isImage ? 'jpg' : 'mp4');
      const path = `${user.id}/broadcast-header-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, file, { cacheControl: '3600', upsert: true, contentType: file.type });
      if (upErr) {
        toast.error(`Upload failed: ${upErr.message}`);
        return;
      }
      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(path);
      onHeaderMediaChange({ type: mediaKind, url: publicUrl });
      toast.success(isImage ? 'Image added' : 'Video added');
    } finally {
      setMediaUploading(false);
    }
  }

  function applyLink() {
    if (!mediaKind) return;
    const url = linkDraft.trim();
    if (!/^https:\/\/\S+$/i.test(url)) {
      toast.error('Paste a public https:// link to the file.');
      return;
    }
    onHeaderMediaChange({ type: mediaKind, url });
    setLinkDraft('');
  }

  const mediaMissing = !!mediaKind && !headerMedia;

  const previewContact = firstContact ?? SAMPLE_CONTACT;
  const previewCustomValues = useMemo(
    () => (firstContact ? firstContactCustomValues : new Map<string, string>()),
    [firstContact, firstContactCustomValues],
  );

  /**
   * Preview text broken into segments so each substituted placeholder
   * can be highlighted inline — showing at a glance which words in the
   * bubble are dynamic and where each one comes from, rather than a
   * flat wall of text that reads identically to the final message.
   */
  const previewSegments = useMemo(() => {
    const parts = template.body_text.split(/(\{\{\d+\}\})/g);
    return parts
      .filter((part) => part.length > 0)
      .map((part) => {
        const match = part.match(/^\{\{(\d+)\}\}$/);
        if (!match) return { text: part, dynamic: false, source: '' };

        const key = match[1];
        const mapping = variables[key];
        let text = part;
        let source = 'Not mapped yet';

        if (mapping?.value) {
          if (mapping.type === 'static') {
            text = mapping.value;
            source = 'Static value';
          } else if (mapping.type === 'field') {
            const fieldMap: Record<string, string | undefined> = {
              name: previewContact.name,
              phone: previewContact.phone,
              email: previewContact.email,
              company: previewContact.company,
            };
            text = fieldMap[mapping.value] ?? part;
            source = contactFields.find((f) => f.value === mapping.value)?.label ?? 'Contact field';
          } else if (mapping.type === 'custom_field') {
            text = previewCustomValues.get(mapping.value) || part;
            source = customFields.find((f) => f.id === mapping.value)?.field_name ?? 'Custom field';
          }
        }
        return { text, dynamic: true, source };
      });
  }, [template.body_text, variables, previewContact, previewCustomValues, customFields]);

  const previewText = useMemo(
    () => previewSegments.map((s) => s.text).join(''),
    [previewSegments],
  );

  const previewLabel = firstContact
    ? firstContact.name || firstContact.phone
    : 'sample data';

  function copyPreview() {
    navigator.clipboard.writeText(previewText).then(
      () => toast.success('Preview text copied'),
      () => toast.error('Could not copy'),
    );
  }

  const sourceBtn = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
      active
        ? 'border-[var(--brand)] bg-[var(--brand-50)] text-[color:var(--brand-deep)]'
        : 'border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink-2)] hover:border-[var(--brand-200)] hover:bg-[var(--brand-50)]'
    }`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[color:var(--ink)]">Personalize message</h2>
        <p className="mt-1 text-sm text-[color:var(--ink-2)]">
          Fill in each variable with a contact field, a custom field, or a fixed value. The preview on the
          right updates as you go.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ── Left: header media + variables ── */}
        <div className="min-w-0 space-y-4">
          {mediaKind && (
            <section
              className={`rounded-xl border bg-[var(--surface)] p-5 shadow-sm ${
                mediaMissing ? 'border-amber-300' : 'border-[var(--line)]'
              }`}
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--ink)]">
                    <ImageIcon className="h-4 w-4 text-[var(--brand)]" />
                    Header {mediaKind}
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      Required
                    </span>
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--ink-2)]">
                    This template has a {mediaKind} header. WhatsApp needs the {mediaKind} attached to every
                    message, and rejects the broadcast without it.
                  </p>
                </div>
              </div>

              {headerMedia ? (
                <div className="flex items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2.5">
                  {headerMedia.type === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={headerMedia.url} alt="" className="h-14 w-14 rounded-md object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-md bg-[var(--line)]">
                      <ImageIcon className="h-5 w-5 text-[var(--ink-3)]" />
                    </div>
                  )}
                  <p className="min-w-0 flex-1 truncate text-xs text-[color:var(--ink-2)]">{headerMedia.url}</p>
                  <button
                    type="button"
                    onClick={() => onHeaderMediaChange(null)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <label
                    htmlFor="broadcast-header-media"
                    className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] px-4 py-6 text-center transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-50)]"
                  >
                    {mediaUploading ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
                    ) : (
                      <Upload className="h-5 w-5 text-[var(--ink-3)]" />
                    )}
                    <span className="text-sm font-medium text-[color:var(--ink)]">
                      {mediaUploading ? 'Uploading…' : `Upload ${mediaKind}`}
                    </span>
                    <span className="text-xs text-[color:var(--ink-3)]">
                      {mediaKind === 'image' ? 'JPEG or PNG, up to 5 MB' : 'MP4 or 3GP, up to 16 MB'}
                    </span>
                    <input
                      id="broadcast-header-media"
                      type="file"
                      accept={mediaKind === 'image' ? 'image/jpeg,image/png' : 'video/mp4,video/3gpp'}
                      className="hidden"
                      disabled={mediaUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleMediaFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      value={linkDraft}
                      onChange={(e) => setLinkDraft(e.target.value)}
                      placeholder={`…or paste a public https:// link to the ${mediaKind}`}
                      aria-label={`${mediaKind} link`}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm text-[color:var(--ink)] outline-none placeholder:text-[var(--ink-4)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-100)]"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={applyLink} disabled={!linkDraft.trim()}>
                      Use link
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}

          {placeholders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-8 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand-50)]">
                <Sparkles className="h-5 w-5 text-[var(--brand)]" />
              </div>
              <p className="mt-3 text-sm font-medium text-[color:var(--ink)]">Nothing to personalize</p>
              <p className="mt-1 text-sm text-[color:var(--ink-2)]">
                This template has no variables, so every recipient gets the same message.
              </p>
            </div>
          ) : (
            placeholders.map((placeholder) => {
              const key = placeholder.replace(/^\{\{|\}\}$/g, '');
              const mapping = variables[key] ?? { type: 'static' as VariableType, value: '' };
              const filled = !!mapping.value?.trim();

              return (
                <section
                  key={placeholder}
                  className={`rounded-xl border bg-[var(--surface)] p-5 shadow-sm transition-colors ${
                    filled ? 'border-[var(--line)]' : 'border-amber-300'
                  }`}
                >
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="inline-flex items-center rounded-md bg-[var(--brand-50)] px-2 py-0.5 font-mono text-xs font-semibold text-[color:var(--brand-deep)]">
                      {placeholder}
                    </span>
                    {filled ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-deep)]">
                        <Check className="h-3 w-3" /> Mapped
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-amber-700">Needs a value</span>
                    )}
                  </div>

                  {/* Source picker: three options stay visible, no dropdown */}
                  <div className="mb-3 inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-0.5">
                    {TYPE_OPTIONS.map((opt) => {
                      const active = mapping.type === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateVariable(key, { type: opt.value, value: '' })}
                          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[var(--brand)] !text-[#fff] shadow-sm'
                              : 'text-[color:var(--ink-2)] hover:text-[color:var(--ink)]'
                          }`}
                        >
                          <opt.icon className="h-3.5 w-3.5" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {mapping.type === 'static' ? (
                    <Input
                      value={mapping.value}
                      onChange={(e) => updateVariable(key, { value: e.target.value })}
                      placeholder="Enter the value every recipient sees…"
                      className="border-[var(--line-strong)] bg-[var(--surface)] text-[color:var(--ink)] placeholder:text-[var(--ink-4)]"
                    />
                  ) : mapping.type === 'field' ? (
                    <div className="flex flex-wrap gap-2">
                      {contactFields.map((field) => (
                        <button
                          key={field.value}
                          type="button"
                          onClick={() => updateVariable(key, { value: field.value })}
                          className={sourceBtn(mapping.value === field.value)}
                        >
                          {field.label}
                        </button>
                      ))}
                    </div>
                  ) : loadingFields ? (
                    <p className="text-xs text-[color:var(--ink-3)]">Loading custom fields…</p>
                  ) : customFields.length === 0 ? (
                    <p className="text-xs text-[color:var(--ink-3)]">
                      You have no custom fields yet. Add one in Contacts.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {customFields.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => updateVariable(key, { value: f.id })}
                          className={sourceBtn(mapping.value === f.id)}
                        >
                          {f.field_name}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })
          )}

          {unmappedKeys.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
              Fill every variable before continuing. Still missing{' '}
              <span className="font-mono font-semibold">{unmappedKeys.join(', ')}</span>, which would reach
              recipients as empty text.
            </div>
          )}
        </div>

        {/* ── Right: phone preview ── */}
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-3)]">Live preview</p>
              <button
                type="button"
                onClick={copyPreview}
                className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-deep)] hover:underline"
              >
                <Copy className="h-3 w-3" /> Copy text
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-b from-[#f4f9f6] to-[#e6efe9] px-3 py-6">
              <WaPhonePreview
                businessName={profile?.business_name ?? profile?.full_name ?? 'Your Business'}
                headerType={template.header_type ?? ''}
                headerContent={mediaKind ? (headerMedia?.url ?? '') : (template.header_content ?? '')}
                body={previewText}
                footer={template.footer_text ?? ''}
                buttons={normalizeTemplateButtons(template.buttons)}
                sampleValues={[]}
              />
            </div>
            <p className="mt-3 text-center text-xs text-[color:var(--ink-2)]">
              {loadingPreview ? 'Loading preview…' : `Previewing as ${previewLabel}`}
            </p>
            <p className="mt-1 text-center text-[11px] text-[color:var(--ink-3)]">
              Variables are filled in per recipient when the campaign is sent.
            </p>
          </div>
        </aside>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--line)] pt-5">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <Button
          onClick={onNext}
          disabled={unmappedKeys.length > 0 || mediaMissing || mediaUploading}
          className="bg-[var(--brand)] !text-[#fff] hover:bg-[var(--brand-deep)] disabled:opacity-50"
        >
          Next
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
