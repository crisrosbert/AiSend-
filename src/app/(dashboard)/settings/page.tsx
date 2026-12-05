'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Settings, MessageSquare, Tag, User, Zap, Download, Building2 } from 'lucide-react';
import { WhatsAppConfig } from '@/components/settings/whatsapp-config';
import { BusinessProfile } from '@/components/settings/business-profile';
import { BusinessManager } from '@/components/settings/business-manager';
import { ConnectWhatsApp } from '@/components/settings/connect-whatsapp';
import { TemplateManager } from '@/components/settings/template-manager';
import { TagManager } from '@/components/settings/tag-manager';
import { ProfileForm } from '@/components/settings/profile-form';
import { PasswordForm } from '@/components/settings/password-form';
import { SessionsCard } from '@/components/settings/sessions-card';
import { DataExport } from '@/components/settings/data-export';
import CannedRepliesPage from './canned-replies/page';
import { SettingsV3 } from '@/v3/settings/settings';

const TAB_VALUES = ['profile', 'businesses', 'whatsapp', 'templates', 'tags', 'canned-replies', 'export'] as const;
type TabValue = (typeof TAB_VALUES)[number];

const TABS: { value: TabValue; label: string; icon: typeof User }[] = [
  { value: 'profile',        label: 'Profile',        icon: User },
  { value: 'businesses',     label: 'Businesses',     icon: Building2 },
  { value: 'whatsapp',       label: 'WhatsApp',       icon: Settings },
  { value: 'templates',      label: 'Templates',      icon: MessageSquare },
  { value: 'tags',           label: 'Tags',           icon: Tag },
  { value: 'canned-replies', label: 'Quick Replies',  icon: Zap },
  { value: 'export',         label: 'Export Data',    icon: Download },
];

function isTabValue(v: string | null): v is TabValue {
  return !!v && (TAB_VALUES as readonly string[]).includes(v);
}

function ClassicSettingsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryTab = searchParams.get('tab');
  const tab: TabValue = isTabValue(queryTab) ? queryTab : 'profile';
  // Bumped after Embedded Signup finishes so the config card remounts and refetches.
  const [waRefresh, setWaRefresh] = useState(0);

  const onChange = (next: TabValue) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', next);
    router.replace(`/settings?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#0c1f17]" style={{ fontFamily: 'var(--font-display)' }}>
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your profile, WhatsApp integration, message templates, tags, and quick replies.
        </p>
      </div>

      {/* Tab bar */}
      <div className="mb-6 flex flex-wrap gap-1 rounded-xl border border-[#e7ece9] bg-white p-1.5 shadow-sm">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <button
              key={t.value}
              onClick={() => onChange(t.value)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                active
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              <t.icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* All tabs stay mounted — only hidden/shown via CSS to preserve state */}
      <div className={tab === 'profile' ? 'block' : 'hidden'}>
        <div className="space-y-6">
          <ProfileForm />
          <PasswordForm />
          <SessionsCard />
        </div>
      </div>

      <div className={tab === 'businesses' ? 'block' : 'hidden'}>
        <BusinessManager />
      </div>

      <div className={tab === 'whatsapp' ? 'block' : 'hidden'}>
        <div className="space-y-6">
          <ConnectWhatsApp onConnected={() => setWaRefresh((n) => n + 1)} />
          <WhatsAppConfig key={waRefresh} />
          <BusinessProfile />
        </div>
      </div>

      <div className={tab === 'templates' ? 'block' : 'hidden'}>
        <TemplateManager />
      </div>

      <div className={tab === 'tags' ? 'block' : 'hidden'}>
        <TagManager />
      </div>

      <div className={tab === 'canned-replies' ? 'block' : 'hidden'}>
        <CannedRepliesPage />
      </div>

      {/* Mounted only when open: the export component queries on demand,
          but there is no reason to keep it in the tree otherwise. */}
      {tab === 'export' && (
        <div className="block">
          <DataExport />
        </div>
      )}
    </div>
  );
}

function ClassicSettings() {
  return (
    <Suspense fallback={<div className="h-64 flex items-center justify-center text-sm text-slate-400">Loading…</div>}>
      <ClassicSettingsInner />
    </Suspense>
  );
}

/** Glass look by default. Set NEXT_PUBLIC_SETTINGS_V3=off to bring back the old page. */
export default function SettingsPage() {
  return process.env.NEXT_PUBLIC_SETTINGS_V3 === 'off' ? <ClassicSettings /> : <SettingsV3 />;
}
