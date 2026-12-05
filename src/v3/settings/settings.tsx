"use client";

// src/v3/settings/settings.tsx
// Settings, glass look (design/perfchat-ui-v3/settings.html).
//
// Same tabs, same URL (?tab=...), same components and same logic as the old page.
// Only the frame is new: a glass stage behind everything, a glass header, a glass
// tab bar, and settings.css restyles the cards, inputs and buttons that the existing
// components render. Dialogs open in a portal, so they keep their normal look.
//
// Every tab stays mounted (only hidden), so a half-filled form is not lost when you
// switch tabs. That is how the old page behaved too.

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Download, MessageSquare, Settings, Tag, User, Zap, ExternalLink } from "lucide-react";
import { WhatsAppConfig } from "@/components/settings/whatsapp-config";
import { BusinessProfile } from "@/components/settings/business-profile";
import { BusinessManager } from "@/components/settings/business-manager";
import { ConnectWhatsApp } from "@/components/settings/connect-whatsapp";
import { TemplateManager } from "@/components/settings/template-manager";
import { TagManager } from "@/components/settings/tag-manager";
import { ProfileForm } from "@/components/settings/profile-form";
import { PasswordForm } from "@/components/settings/password-form";
import { SessionsCard } from "@/components/settings/sessions-card";
import { DataExport } from "@/components/settings/data-export";
import CannedRepliesPage from "@/app/(dashboard)/settings/canned-replies/page";
import { isWalletModeClient } from "@/lib/billing/mode";
import "./settings.css";

const TAB_VALUES = ["profile", "businesses", "whatsapp", "templates", "tags", "canned-replies", "export"] as const;
type TabValue = (typeof TAB_VALUES)[number];

const TABS: { value: TabValue; label: string; icon: typeof User }[] = [
  { value: "profile", label: "Profile", icon: User },
  { value: "businesses", label: "Businesses", icon: Building2 },
  { value: "whatsapp", label: "WhatsApp", icon: Settings },
  { value: "templates", label: "Templates", icon: MessageSquare },
  { value: "tags", label: "Tags", icon: Tag },
  { value: "canned-replies", label: "Quick Replies", icon: Zap },
  { value: "export", label: "Export Data", icon: Download },
];

function isTabValue(v: string | null): v is TabValue {
  return !!v && (TAB_VALUES as readonly string[]).includes(v);
}

function SettingsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryTab = searchParams.get("tab");
  const tab: TabValue = isTabValue(queryTab) ? queryTab : "profile";
  // Bumped after Embedded Signup finishes so the config card remounts and refetches.
  const [waRefresh, setWaRefresh] = useState(0);

  const onChange = (next: TabValue) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`/settings?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="st3-glass">
      <i className="st3-blob b1" /><i className="st3-blob b2" /><i className="st3-blob b3" />
      <div className="st3-gin">
        <header className="st3-gl st3-head">
          <div>
            <h1>Settings</h1>
            <p>Manage your profile, WhatsApp integration, message templates, tags, and quick replies.</p>
          </div>
        </header>

        <div className="st3-tabs" role="tablist" aria-label="Settings sections">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => onChange(t.value)}
            >
              <t.icon size={15} />
              {t.label}
            </button>
          ))}
        </div>

        {/* All tabs stay mounted. Only hidden or shown, to keep their state. */}
        <div className="st3-pane" hidden={tab !== "profile"}>
          <div className="st3-g2">
            <div className="st3-stack"><ProfileForm /></div>
            <div className="st3-stack"><PasswordForm /><SessionsCard /></div>
          </div>
        </div>

        <div className="st3-pane" hidden={tab !== "businesses"}>
          <BusinessManager />
        </div>

        <div className="st3-pane" hidden={tab !== "whatsapp"}>
          <div className="st3-g2">
            <div className="st3-stack">
              <ConnectWhatsApp onConnected={() => setWaRefresh((n) => n + 1)} />
              {!isWalletModeClient() && (
                <section className="st3-gl st3-note" aria-label="Payment method">
                  <div>
                    <b>Payment method for message fees</b>
                    <p>Meta bills WhatsApp message fees to the payment method on your WhatsApp Business account. Add it in WhatsApp Manager, under Overview, then Add payment method.</p>
                  </div>
                  <a className="st3-btn" href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noopener noreferrer">
                    Open WhatsApp Manager <ExternalLink size={13} />
                  </a>
                </section>
              )}
              <WhatsAppConfig key={waRefresh} />
            </div>
            <div className="st3-stack"><BusinessProfile /></div>
          </div>
        </div>

        <div className="st3-pane" hidden={tab !== "templates"}>
          <TemplateManager />
        </div>

        <div className="st3-pane" hidden={tab !== "tags"}>
          <TagManager />
        </div>

        <div className="st3-pane" hidden={tab !== "canned-replies"}>
          <CannedRepliesPage />
        </div>

        {/* Mounted only when open: the export component queries on demand. */}
        {tab === "export" && (
          <div className="st3-pane">
            <DataExport />
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsV3() {
  return (
    <Suspense fallback={<div className="st3-loading">Loading…</div>}>
      <SettingsInner />
    </Suspense>
  );
}
