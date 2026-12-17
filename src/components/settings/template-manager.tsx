'use client';
import { TemplateLibrary } from './template-library';
import './template-dialog.css';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2, Loader2, RefreshCw, Link2, Upload, Phone, ExternalLink, MessageSquareReply } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import type { MessageTemplate } from '@/types';

const CATEGORIES = ['Marketing', 'Utility', 'Authentication'] as const;
const HEADER_TYPES = ['text', 'image', 'video', 'document'] as const;

const categoryColors: Record<string, string> = {
  Marketing: 'bg-purple-50 text-purple-700 border-purple-200',
  Utility: 'bg-blue-50 text-blue-700 border-blue-200',
  Authentication: 'bg-amber-50 text-amber-700 border-amber-200',
};

const statusColors: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
  Pending: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-red-50 text-red-700 border-red-200',
  Paused: 'bg-orange-50 text-orange-700 border-orange-200',
  Flagged: 'bg-orange-50 text-orange-700 border-orange-200',
  Disabled: 'bg-slate-100 text-slate-500 border-slate-200',
};

interface TemplateButtonForm {
  type: 'url' | 'phone' | 'quick_reply';
  text: string;
  value: string;
}

interface TemplateFormData {
  name: string;
  category: MessageTemplate['category'];
  language: string;
  body_text: string;
  header_type: string;
  header_content: string;
  footer_text: string;
  buttons: TemplateButtonForm[];
  /** One sample value per {{n}} placeholder in body_text, index-aligned. */
  sampleValues: string[];
}

const emptyForm: TemplateFormData = {
  name: '', category: 'Marketing', language: 'en_US',
  body_text: '', header_type: '', header_content: '', footer_text: '',
  buttons: [], sampleValues: [],
};

const URL_BUTTON_LIMIT = 2;
const PHONE_BUTTON_LIMIT = 1;
// Meta's API accepts up to 10 Quick Reply buttons, but past 3 they stop
// laying out well as tap targets on a phone screen, so entry is capped
// here rather than at Meta's real ceiling.
const QUICK_REPLY_LIMIT = 3;

/** Highest {{n}} placeholder index used in a template body, e.g. 2 for "Hi {{1}}, {{2}} starts soon." */
function maxPlaceholder(text: string): number {
  let max = 0;
  const re = /\{\{\s*(\d+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const n = parseInt(m[1], 10);
    if (n > max) max = n;
  }
  return max;
}

// Template languages offered in the form. The value is the exact code Meta uses.
const TEMPLATE_LANGUAGES: { code: string; label: string }[] = [
  { code: 'en_US', label: 'English (US)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'en_GB', label: 'English (UK)' },
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'Bengali' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'mr', label: 'Marathi' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ur', label: 'Urdu' },
  { code: 'es', label: 'Spanish' },
  { code: 'es_ES', label: 'Spanish (Spain)' },
  { code: 'es_MX', label: 'Spanish (Mexico)' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'pt_BR', label: 'Portuguese (Brazil)' },
  { code: 'pt_PT', label: 'Portuguese (Portugal)' },
  { code: 'nl', label: 'Dutch' },
  { code: 'pl', label: 'Polish' },
  { code: 'ru', label: 'Russian' },
  { code: 'tr', label: 'Turkish' },
  { code: 'ar', label: 'Arabic' },
  { code: 'id', label: 'Indonesian' },
];

const DEVANAGARI = /[\u0900-\u097F]/;

export function TemplateManager() {
  const supabase = createClient();
  const { user, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [form, setForm] = useState<TemplateFormData>(emptyForm);
  const [mediaMode, setMediaMode] = useState<'link' | 'upload'>('link');
  const [mediaUploading, setMediaUploading] = useState(false);
  const [buttonMode, setButtonMode] = useState<'none' | 'cta' | 'quick_reply'>('none');
  const [enableClickTracking, setEnableClickTracking] = useState(false);
  const [clickCounts, setClickCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (authLoading) return;
    if (!user) { setLoading(false); return; }
    fetchTemplates(user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id]);

  async function fetchTemplates(userId: string) {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('message_templates')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setTemplates(data || []);
      await fetchClickCounts((data || []).map((t) => t.id));
    } catch (err) {
      console.error('Failed to fetch templates:', err);
      toast.error('Failed to load templates');
    } finally {
      setLoading(false);
    }
  }

  async function fetchClickCounts(templateIds: string[]) {
    if (templateIds.length === 0) { setClickCounts({}); return; }
    const { data, error } = await supabase
      .from('template_link_clicks')
      .select('template_id')
      .in('template_id', templateIds);
    if (error) { console.error('Failed to fetch click counts:', error); return; }
    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      counts[row.template_id] = (counts[row.template_id] ?? 0) + 1;
    }
    setClickCounts(counts);
  }

  async function handleMediaUpload(file: File) {
    if (!user) return;
    const isImage = form.header_type === 'image';
    if (isImage && !file.type.startsWith('image/')) {
      toast.error('Choose an image file.');
      return;
    }
    if (!isImage && !file.type.startsWith('video/')) {
      toast.error('Choose a video file.');
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      toast.error(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 16 MB.`);
      return;
    }
    setMediaUploading(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || (isImage ? 'jpg' : 'mp4');
      const path = `${user.id}/template-header-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, file, { cacheControl: '3600', upsert: true, contentType: file.type });
      if (upErr) { toast.error(`Upload failed: ${upErr.message}`); return; }
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);
      setForm((f) => ({ ...f, header_content: publicUrl }));
      toast.success('Uploaded — this is the sample Meta will review');
    } finally {
      setMediaUploading(false);
    }
  }

  async function handleSave() {
    if (!form.name.trim()) { toast.error('Template name is required'); return; }
    if (!form.body_text.trim()) { toast.error('Body text is required'); return; }
    if ((form.header_type === 'image' || form.header_type === 'video') && !form.header_content.trim()) {
      toast.error(`Add ${form.header_type === 'image' ? 'an image' : 'a video'} for the header, or set Header Type to None.`);
      return;
    }
    for (const btn of form.buttons) {
      if (btn.type === 'quick_reply') {
        if (!btn.text.trim()) continue;
        continue;
      }
      const value = btn.value.trim();
      if (!btn.text.trim() || !value) continue;
      if (btn.type === 'phone' && !value.startsWith('+')) {
        toast.error(`"${btn.text}" button needs the country code too, e.g. +91XXXXXXXXXX — not just ${value}.`);
        return;
      }
      if (btn.type === 'url' && !/^https?:\/\/.+/i.test(value)) {
        toast.error(`"${btn.text}" button needs a full https:// link.`);
        return;
      }
    }
    try {
      setSaving(true);
      if (!user) { toast.error('Not authenticated'); return; }

      // Submit to Meta for approval via the create route. This both
      // POSTs to Meta AND mirrors the row locally with
      // status Pending. The old behavior (Supabase-only insert) created
      // templates Meta never saw, which then failed on send with #132001.
      const res = await fetch('/api/whatsapp/templates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          category: form.category,
          language: form.language.trim() || 'en_US',
          body_text: form.body_text.trim(),
          header_type: form.header_type || undefined,
          header_text: form.header_type === 'text' ? form.header_content?.trim() || undefined : undefined,
          header_media_url:
            form.header_type === 'image' || form.header_type === 'video'
              ? form.header_content?.trim() || undefined
              : undefined,
          footer_text: form.footer_text.trim() || undefined,
          buttons: form.buttons
            .filter((b) => b.type === 'quick_reply' ? b.text.trim() : b.text.trim() && b.value.trim())
            .map((b) => ({ type: b.type, text: b.text.trim(), value: b.value.trim() })),
          sample_values: form.sampleValues,
          enable_click_tracking: enableClickTracking && form.buttons.some((b) => b.type === 'url'),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Submit failed (HTTP ${res.status})`);
      }

      if (data.warning) {
        toast.warning(data.warning);
      } else {
        toast.success('Template submitted to Meta for approval');
      }
      setDialogOpen(false);
      setForm(emptyForm);
      setMediaMode('link');
      setButtonMode('none');
      setEnableClickTracking(false);
      await fetchTemplates(user.id);
    } catch (err) {
      console.error('Save error:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to submit template');
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncFromMeta() {
    if (!user) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/whatsapp/templates/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Sync failed (HTTP ${res.status})`);
      toast.success(
        `Synced ${data.total} template${data.total === 1 ? '' : 's'} from Meta` +
          (data.inserted || data.updated ? ` (${data.inserted} new, ${data.updated} updated)` : ''),
      );
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        const preview = data.errors.slice(0, 3).map(
          (e: { name: string; language: string; message: string }) => `${e.name} (${e.language})`,
        );
        const suffix = data.errors.length > 3 ? `, +${data.errors.length - 3} more` : '';
        toast.error(`Failed to sync: ${preview.join(', ')}${suffix}`);
      }
      if (data.truncated) {
        toast.warning('Hit Meta pagination cap — more templates may exist.');
      }
      await fetchTemplates(user.id);
    } catch (err) {
      console.error('Template sync error:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to sync templates');
    } finally {
      setSyncing(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const { error } = await supabase.from('message_templates').delete().eq('id', id);
      if (error) throw error;
      toast.success('Template deleted');
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      console.error('Delete error:', err);
      toast.error('Failed to delete template');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-4">
      {/* YOUR TEMPLATES */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#0c1f17]" style={{ fontFamily: 'var(--font-display)' }}>
            Your Message Templates
          </h2>
          <p className="text-sm text-slate-500">
            Meta requires every template to be approved in WhatsApp Manager before it can be
            sent — use &quot;Sync from Meta&quot; to pull your approved list.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleSyncFromMeta}
            disabled={syncing}
            className="border-[#e7ece9] bg-white text-slate-600 hover:bg-slate-50"
            title="Pull approved templates from your Meta WhatsApp Business Account"
          >
            <RefreshCw className={`size-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing…' : 'Sync from Meta'}
          </Button>
          <Button
            onClick={() => { setForm(emptyForm); setMediaMode('link'); setButtonMode('none'); setEnableClickTracking(false); setDialogOpen(true); }}
            className="bg-emerald-500 hover:bg-emerald-600 text-white"
          >
            <Plus className="size-4" />
            New Template
          </Button>
        </div>
      </div>

      {templates.length === 0 ? (
        <Card className="bg-white border-[#e7ece9]">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-slate-500 text-sm">No templates yet.</p>
            <p className="text-slate-400 text-xs mt-1">Use a template from the library below or create your own.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {templates.map((template) => (
            <Card key={template.id} className="bg-white border-[#e7ece9]">
              <CardContent className="flex items-start justify-between pt-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-[#0c1f17]">{template.name}</h3>
                    <Badge className={`text-xs border ${categoryColors[template.category] || ''}`}>
                      {template.category}
                    </Badge>
                    <Badge className={`text-xs border ${statusColors[template.status || 'Draft'] || ''}`}>
                      {template.status || 'Draft'}
                    </Badge>
                    {template.language && (
                      <span className="text-xs text-slate-400 uppercase">{template.language}</span>
                    )}
                    {clickCounts[template.id] > 0 && (
                      <Badge className="text-xs border bg-sky-50 text-sky-700 border-sky-200">
                        <ExternalLink className="h-3 w-3 mr-1" />
                        {clickCounts[template.id]} click{clickCounts[template.id] === 1 ? '' : 's'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-slate-500 line-clamp-2 whitespace-pre-line">{template.body_text}</p>
                  {template.footer_text && (
                    <p className="text-xs text-slate-400 italic">{template.footer_text}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(template.id)}
                  className="text-slate-400 hover:text-red-500 hover:bg-red-50 shrink-0 ml-2"
                >
                  <Trash2 className="size-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* DIVIDER */}
      <div className="border-t border-[#e7ece9]" />

      {/* PRE-BUILT TEMPLATE LIBRARY — below the user's own templates so "New Template" is the first thing on the tab */}
      <TemplateLibrary onUsed={() => { if (user) fetchTemplates(user.id); }} />

      {/* New Template Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="tpl-dialog flex max-h-[92vh] flex-col gap-0 overflow-hidden bg-white border-[#e7ece9] p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-[#e7ece9] px-4 pt-4 pb-3">
            <DialogTitle className="text-[#0c1f17]">New Message Template</DialogTitle>
            <DialogDescription className="text-slate-500">
              Create a new WhatsApp message template.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
            <div className="space-y-2">
              <Label className="text-slate-700">Template Name</Label>
              <Input
                placeholder="e.g. order_confirmation"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="bg-white border-[#e7ece9] text-[#0c1f17] placeholder:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-700">Category</Label>
                <Select
                  value={form.category}
                  onValueChange={(val) => setForm({ ...form, category: val as MessageTemplate['category'] })}
                >
                  <SelectTrigger className="w-full bg-white border-[#e7ece9] text-[#0c1f17]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#e7ece9]">
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat} className="text-[#0c1f17] focus:bg-slate-100">
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-slate-700">Language</Label>
                <Select
                  value={form.language || 'en_US'}
                  onValueChange={(val) => setForm({ ...form, language: val || 'en_US' })}
                >
                  <SelectTrigger className="w-full bg-white border-[#e7ece9] text-[#0c1f17]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#e7ece9]">
                    {/* A language already on the form that is not in the list (older template) stays selectable. */}
                    {!TEMPLATE_LANGUAGES.some((l) => l.code === form.language) && form.language && (
                      <SelectItem value={form.language} className="text-[#0c1f17] focus:bg-slate-100">
                        {form.language}
                      </SelectItem>
                    )}
                    {TEMPLATE_LANGUAGES.map((l) => (
                      <SelectItem key={l.code} value={l.code} className="text-[#0c1f17] focus:bg-slate-100">
                        {l.label} · {l.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {DEVANAGARI.test(form.body_text) && form.language !== 'hi' ? (
                  <p className="text-[11px] text-amber-700">
                    Your message is in Hindi, so choose Hindi (hi) here.{' '}
                    <button
                      type="button"
                      className="font-medium underline"
                      onClick={() => setForm({ ...form, language: 'hi' })}
                    >
                      Set to Hindi
                    </button>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Must match the language the template will be approved under on Meta; <code>en_US</code> and{' '}
                    <code>hi</code> are different.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-slate-700">Header Type</Label>
              <Select
                value={form.header_type}
          onValueChange={(val) => {
            const next = val && val !== 'none' ? val : '';
            setForm({ ...form, header_type: next });
            // Image/video headers open straight on "Upload a file" so no extra click is needed.
            if (next === 'image' || next === 'video') setMediaMode('upload');
          }}
              >
                <SelectTrigger className="w-full bg-white border-[#e7ece9] text-[#0c1f17]">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#e7ece9]">
                  <SelectItem value="none" className="text-[#0c1f17] focus:bg-slate-100">None</SelectItem>
                  {HEADER_TYPES.map((type) => (
                    <SelectItem key={type} value={type} className="text-[#0c1f17] focus:bg-slate-100">
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.header_type === 'text' && (
              <div className="space-y-2">
                <Label className="text-slate-700">Header Text</Label>
                <Input
                  placeholder="Header text (shown bold at top)"
                  value={form.header_content}
                  onChange={(e) => setForm({ ...form, header_content: e.target.value })}
                  className="bg-white border-[#e7ece9] text-[#0c1f17] placeholder:text-slate-400"
                />
              </div>
            )}

            {(form.header_type === 'image' || form.header_type === 'video') && (
              <div className="space-y-2">
                <Label className="text-slate-700">
                  Header {form.header_type === 'image' ? 'Image' : 'Video'}
                </Label>
                <div className="inline-flex rounded-lg border border-[#e7ece9] bg-[#f8faf9] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMediaMode('link')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mediaMode === 'link' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500 hover:text-[#0c1f17]'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" /> Paste a link
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode('upload')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      mediaMode === 'upload' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500 hover:text-[#0c1f17]'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload a file
                  </button>
                </div>

                {mediaMode === 'link' ? (
                  <Input
                    placeholder={form.header_type === 'image' ? 'https://…/photo.jpg' : 'https://…/clip.mp4'}
                    value={form.header_content}
                    onChange={(e) => setForm({ ...form, header_content: e.target.value })}
                    className="border-[#e7ece9] bg-white text-[#0c1f17] placeholder:text-slate-400"
                  />
                ) : (
                  <div className="tpl-upload">
                    <input
                      id="tpl-media-file"
                      type="file"
                      className="tpl-upload-input"
                      accept={form.header_type === 'image' ? 'image/*' : 'video/*'}
                      disabled={mediaUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleMediaUpload(file);
                      }}
                    />
                    <label htmlFor="tpl-media-file" className="tpl-upload-btn" aria-disabled={mediaUploading}>
                      <Upload className="h-4 w-4" />
                      {mediaUploading ? 'Uploading…' : form.header_content ? `Replace ${form.header_type}` : `Choose ${form.header_type}`}
                    </label>
                    <span className="tpl-upload-hint">
                      {form.header_content ? 'Uploaded. You can replace it.' : `${form.header_type === 'image' ? 'JPG or PNG' : 'MP4'}, up to 16 MB`}
                    </span>
                  </div>
                )}
                {mediaUploading && (
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Loader2 className="size-3 animate-spin" /> Uploading…
                  </p>
                )}
                {form.header_content && (
                  <p className="text-[11px] text-emerald-600 truncate">✓ {form.header_content}</p>
                )}
                <p className="text-[11px] text-slate-400">
                  This is only the sample Meta reviews the template with — you pick the real{' '}
                  {form.header_type} per contact when you actually send.
                </p>
              </div>
            )}

            {form.header_type === 'document' && (
              <p className="text-[11px] text-amber-600">
                Document headers aren&apos;t supported here yet — create this one from Meta Business Manager instead.
              </p>
            )}

            <div className="space-y-2">
              <Label className="text-slate-700">Body Text</Label>
              <Textarea
                placeholder="Enter your template message body. Use {{1}}, {{2}} for variables."
                value={form.body_text}
                onChange={(e) => setForm({ ...form, body_text: e.target.value })}
                rows={4}
                className="bg-white border-[#e7ece9] text-[#0c1f17] placeholder:text-slate-400 resize-none"
              />
            </div>

            {/* Sample Values — a real value per {{n}} placeholder, shown
                to Meta's reviewers and in the preview below, instead of
                a generic "Sample1"/"Sample2" filler. */}
            {maxPlaceholder(form.body_text) > 0 && (
              <div className="space-y-2">
                <Label className="text-slate-700">Sample Values</Label>
                <p className="text-[11px] text-slate-400">
                  Specify a realistic value for each variable — these are what Meta&apos;s reviewers
                  (and your own preview) see in place of <code>{'{{1}}'}</code>, <code>{'{{2}}'}</code>…
                </p>
                <div className="space-y-2">
                  {Array.from({ length: maxPlaceholder(form.body_text) }, (_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-xs font-medium text-slate-500">{`{{${i + 1}}}`}</span>
                      <Input
                        placeholder={`e.g. ${i === 0 ? 'Mohit' : '5'}`}
                        value={form.sampleValues[i] ?? ''}
                        onChange={(e) => {
                          const next = [...form.sampleValues];
                          next[i] = e.target.value;
                          setForm({ ...form, sampleValues: next });
                        }}
                        className="bg-white border-[#e7ece9] text-[#0c1f17] placeholder:text-slate-400"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-slate-700">Footer Text</Label>
              <Input
                placeholder="Optional footer text"
                value={form.footer_text}
                onChange={(e) => setForm({ ...form, footer_text: e.target.value })}
                className="bg-white border-[#e7ece9] text-[#0c1f17] placeholder:text-slate-400"
              />
            </div>

            {/* Buttons — Meta does not allow Call-to-Action (URL/Phone)
                buttons and Quick Reply buttons on the same template, so
                this is a mode choice, not a free-for-all list. Switching
                modes clears whatever was in the other mode. */}
            <div className="space-y-3">
              <Label className="text-slate-700">Interactive Actions</Label>
              <p className="text-[11px] text-slate-400">
                In addition to your message, you can send actions with it — either buttons that
                open a link/call, or quick-tap reply chips. Not both on the same template.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                {([
                  { value: 'none', label: 'None' },
                  { value: 'cta', label: 'Call to Actions' },
                  { value: 'quick_reply', label: 'Quick Replies' },
                ] as const).map((opt) => (
                  <label key={opt.value} className="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="button-mode"
                      checked={buttonMode === opt.value}
                      onChange={() => { setButtonMode(opt.value); setForm({ ...form, buttons: [] }); }}
                      className="accent-emerald-500"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>

              {buttonMode === 'quick_reply' ? (
                <div className="space-y-2">
                  {form.buttons.map((btn, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg border border-[#e7ece9] bg-[#f8faf9] p-2">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-emerald-600 border border-[#e7ece9]">
                        <MessageSquareReply className="h-3.5 w-3.5" />
                      </span>
                      <Input
                        placeholder="e.g. Yes, tell me more"
                        value={btn.text}
                        maxLength={25}
                        onChange={(e) => {
                          const next = [...form.buttons];
                          next[i] = { ...next[i], text: e.target.value };
                          setForm({ ...form, buttons: next });
                        }}
                        className="border-[#e7ece9] bg-white text-[#0c1f17] placeholder:text-slate-400"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setForm({ ...form, buttons: form.buttons.filter((_, j) => j !== i) })}
                        className="shrink-0 text-slate-400 hover:text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={form.buttons.length >= QUICK_REPLY_LIMIT}
                    onClick={() => setForm({ ...form, buttons: [...form.buttons, { type: 'quick_reply', text: '', value: '' }] })}
                    className="border-[#e7ece9] text-slate-600 hover:bg-[#f8faf9]"
                  >
                    <MessageSquareReply className="h-3.5 w-3.5" /> Add Quick Reply
                  </Button>
                  <p className="text-[11px] text-slate-400">
                    Up to {QUICK_REPLY_LIMIT} reply chips, max 25 characters each.
                  </p>
                </div>
              ) : buttonMode === 'cta' ? (
                <div className="space-y-2">
                  {form.buttons.map((btn, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg border border-[#e7ece9] bg-[#f8faf9] p-2">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-emerald-600 border border-[#e7ece9]">
                        {btn.type === 'url' ? <ExternalLink className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}
                      </span>
                      <Input
                        placeholder={btn.type === 'url' ? 'Visit Website' : 'Call Now'}
                        value={btn.text}
                        maxLength={25}
                        onChange={(e) => {
                          const next = [...form.buttons];
                          next[i] = { ...next[i], text: e.target.value };
                          setForm({ ...form, buttons: next });
                        }}
                        className="w-32 shrink-0 border-[#e7ece9] bg-white text-[#0c1f17] placeholder:text-slate-400"
                      />
                      <Input
                        placeholder={btn.type === 'url' ? 'https://performancemktg.net' : '+91XXXXXXXXXX'}
                        value={btn.value}
                        onChange={(e) => {
                          const next = [...form.buttons];
                          next[i] = { ...next[i], value: e.target.value };
                          setForm({ ...form, buttons: next });
                        }}
                        className="border-[#e7ece9] bg-white text-[#0c1f17] placeholder:text-slate-400"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setForm({ ...form, buttons: form.buttons.filter((_, j) => j !== i) })}
                        className="shrink-0 text-slate-400 hover:text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={form.buttons.filter((b) => b.type === 'url').length >= URL_BUTTON_LIMIT}
                      onClick={() => setForm({ ...form, buttons: [...form.buttons, { type: 'url', text: 'Visit Website', value: '' }] })}
                      className="border-[#e7ece9] text-slate-600 hover:bg-[#f8faf9]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Visit Website
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={form.buttons.filter((b) => b.type === 'phone').length >= PHONE_BUTTON_LIMIT}
                      onClick={() => setForm({ ...form, buttons: [...form.buttons, { type: 'phone', text: 'Call Now', value: '' }] })}
                      className="border-[#e7ece9] text-slate-600 hover:bg-[#f8faf9]"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Now
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Up to {URL_BUTTON_LIMIT} website buttons and {PHONE_BUTTON_LIMIT} call button — Meta&apos;s limit per template.
                    Phone numbers need the country code, e.g. <code>+91…</code>, not just the 10 digits.
                  </p>

                  {/* Click tracking — backed by an actual count (see the badge
                      on each template card below), not just a promise. */}
                  {form.buttons.some((b) => b.type === 'url') && (
                    <label className="flex items-start gap-2 rounded-lg border border-[#e7ece9] bg-[#f8faf9] p-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableClickTracking}
                        onChange={(e) => setEnableClickTracking(e.target.checked)}
                        className="mt-0.5 accent-emerald-500"
                      />
                      <span className="text-xs text-slate-600">
                        <span className="font-medium text-[#0c1f17]">Enable Click Tracking</span>
                        <br />
                        Route the Visit Website button through PerfChat first, so taps show up as a real
                        count on this template — visible to every plan, not just a toggle.
                      </span>
                    </label>
                  )}
                </div>
              ) : null}
            </div>

            {/* Live WhatsApp-style preview */}
            <div className="space-y-2">
              <Label className="text-slate-700">Preview</Label>
              <div className="rounded-xl bg-[#e5ddd5] p-4">
                <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 shadow-sm">
                  {form.header_type === 'text' && form.header_content.trim() && (
                    <p className="mb-1 text-sm font-bold text-[#0c1f17] whitespace-pre-line">
                      {form.header_content}
                    </p>
                  )}
                  {form.header_type === 'image' && form.header_content.trim() && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.header_content}
                      alt=""
                      className="mb-1.5 max-h-40 w-full rounded-md object-cover"
                    />
                  )}
                  {form.header_type === 'video' && form.header_content.trim() && (
                    <video
                      src={form.header_content}
                      controls
                      className="mb-1.5 max-h-40 w-full rounded-md bg-black"
                    />
                  )}
                  <p className="text-sm text-[#0c1f17] whitespace-pre-line">
                    {form.body_text.trim()
                      ? form.body_text.replace(
                          /\{\{\s*(\d+)\s*\}\}/g,
                          (_, n) => form.sampleValues[Number(n) - 1]?.trim() || `[{{${n}}}]`,
                        )
                      : 'Your message body will appear here…'}
                  </p>
                  {form.footer_text.trim() && (
                    <p className="mt-1 text-xs text-slate-500 whitespace-pre-line">
                      {form.footer_text}
                    </p>
                  )}
                  <span className="mt-1 block text-right text-[10px] text-slate-400">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                {buttonMode === 'quick_reply' && form.buttons.filter((b) => b.text.trim()).length > 0 && (
                  <div className="ml-auto flex max-w-[85%] flex-wrap gap-1.5 pt-1.5">
                    {form.buttons.filter((b) => b.text.trim()).map((btn, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full border border-[#e7ece9] bg-white px-2.5 py-1 text-xs font-medium text-[#128C7E] shadow-sm"
                      >
                        <MessageSquareReply className="h-3 w-3" />
                        {btn.text}
                      </span>
                    ))}
                  </div>
                )}
                {buttonMode === 'cta' && form.buttons.filter((b) => b.text.trim()).length > 0 && (
                  <div className="ml-auto max-w-[85%] overflow-hidden rounded-lg bg-white shadow-sm">
                    {form.buttons.filter((b) => b.text.trim()).map((btn, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-center gap-1.5 border-t border-[#e7ece9] px-3 py-2 text-sm font-medium text-[#128C7E]"
                      >
                        {btn.type === 'url' ? <ExternalLink className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />}
                        {btn.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Variables like <code>{'{{1}}'}</code> are filled per-contact when you send.
              </p>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none border-t border-[#e7ece9] bg-white px-4 py-3 shadow-[0_-6px_12px_-6px_rgba(12,31,23,0.12)]">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              className="border-[#e7ece9] text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-emerald-500 hover:bg-emerald-600 text-white"
            >
              {saving ? (<><Loader2 className="size-4 animate-spin" />Submitting…</>) : 'Submit to Meta'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
