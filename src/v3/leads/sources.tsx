"use client";

// src/v3/leads/sources.tsx — "Lead sources" (/leads/sources), v3 look.
// Logic is the SAME as the old page: load / create / revoke keys through
// /api/lead-sources, Facebook round-trip banner, clipboard copy.
// Only the markup and CSS changed (cards, chips, script box).

import { useCallback, useEffect, useState } from "react";
import {
  Plus, Copy, Check, Trash2, Loader2, AlertCircle, CheckCircle2, MessageCircle, Globe, Megaphone,
} from "lucide-react";
import { toast } from "sonner";
import { PageHead } from "@/components/ui/page-head";
import { Button } from "@/components/ui/button";
import "@/v3/shared/shared-v3.css";
import "./leads.css";
import { LeadsTabsV3 } from "./leads-tabs";

interface LeadSource {
  id: string;
  name: string;
  source_type: string;
  api_key: string;
  public_key: string | null;
  allowed_domains: string[] | null;
  clicks_30d?: { call_click: number; whatsapp_click: number };
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
  meta_page_id: string | null;
}

// Facebook Lead Ads stays switched off unless NEXT_PUBLIC_ENABLE_LEAD_ADS=true
// (it needs extra Meta permissions that are not in the current app review).
const LEAD_ADS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_LEAD_ADS === "true";

const KEY_SOURCE_TYPES = [
  { value: "website_form", label: "Website form" },
  { value: "google_ads", label: "Google Ads lead form" },
  { value: "other", label: "Other (Zapier / Make / custom)" },
];

const META_ERRORS: Record<string, string> = {
  not_configured: "Meta connection isn't switched on for this server yet (META_APP_ID / META_APP_SECRET are not set).",
  cancelled: "Facebook connection was cancelled. Press Connect to try again.",
  invalid_state: "That connection attempt took longer than 10 minutes and expired. Please press Connect again and finish quickly.",
  no_code: "Facebook returned without an authorisation code. If your Meta app uses Facebook Login for Business, set META_LOGIN_CONFIG_ID (a Configuration with the lead permissions) and redeploy.",
  wrong_user: "You were signed in to a different account when you came back from Facebook. Sign in again and press Connect.",
  bad_state: "The connection could not be verified (state mismatch). Check META_APP_SECRET is the same on this deployment, then press Connect again.",
  no_pages: "No Facebook Pages were shared. In the Facebook dialog, tick the Page that runs your lead ads.",
  subscribe_failed: "Meta wouldn't let us subscribe to that Page's leads. You need to be an admin of the Page with lead access.",
  exchange_failed: "Facebook sign-in failed.",
};

export function LeadSourcesV3() {
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [sourceType, setSourceType] = useState("website_form");
  const [domain, setDomain] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/lead-sources", { cache: "no-store" });
      const json = await res.json();
      setSources(json.lead_sources ?? []);
    } catch {
      toast.error("Could not load lead sources");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // The Facebook round trip comes back as query params.
    const p = new URLSearchParams(window.location.search);
    const meta = p.get("meta");
    if (meta === "connected") {
      const n = Number(p.get("count") || 1);
      setBanner({ ok: true, text: `Connected ${n} Facebook Page${n === 1 ? "" : "s"}. New leads will appear in All leads automatically.` });
    } else if (meta === "error") {
      const reason = p.get("reason") || "";
      const extra = p.get("page") || p.get("detail");
      setBanner({ ok: false, text: `${META_ERRORS[reason] ?? "Could not connect Facebook."}${extra ? ` (${extra})` : ""}` });
    }
    if (meta) window.history.replaceState(null, "", window.location.pathname);
  }, [load]);

  const metaPages = sources.filter((s) => s.source_type === "meta_leadgen");
  const keySources = sources.filter((s) => s.source_type !== "meta_leadgen");

  const handleCreate = async () => {
    if (!name.trim()) { toast.error('Give this source a name, e.g. "Clinic website form"'); return; }
    setCreating(true);
    try {
      const res = await fetch("/api/lead-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, source_type: sourceType, allowed_domains: domain }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      setName(""); setDomain("");
      toast.success("Website source created. Copy the script below onto that site.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create key");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (s: LeadSource) => {
    const msg = s.source_type === "meta_leadgen"
      ? `Disconnect ${s.name}? Its Meta lead forms will stop sending leads here.`
      : "Revoke this key? Anything still using it will stop being able to send leads.";
    if (!confirm(msg)) return;
    try {
      const res = await fetch(`/api/lead-sources/${s.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
      setSources((list) => list.filter((x) => x.id !== s.id));
      toast.success(s.source_type === "meta_leadgen" ? "Page disconnected" : "Key revoked");
    } catch {
      toast.error("Could not remove this source");
    }
  };

  const copy = (id: string, text: string, what: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success(`${what} copied`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const scriptOrigin = typeof window !== "undefined" ? window.location.origin : "https://your-app";
  const ingestUrl = typeof window !== "undefined" ? `${window.location.origin}/api/leads/ingest` : "/api/leads/ingest";

  return (
    <div className="w-full px-5 pb-20 pt-5 sm:px-7 lg:px-10 lg:pb-10">
      <PageHead
        title="Lead sources"
        subtitle="Connect every place your leads come from. They all land in one list, de-duplicated by phone number."
      />
      <LeadsTabsV3 active="sources" />

      {LEAD_ADS_ENABLED && banner && (
        <div role="alert" className={`ld3-note ${banner.ok ? "ok" : "bad"}`}>
          {banner.ok ? <CheckCircle2 size={16} aria-hidden /> : <AlertCircle size={16} aria-hidden />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* ── 1. Meta Lead Ads ── */}
      {LEAD_ADS_ENABLED && (
        <section className="ld3-src">
          <div className="ld3-sh">
            <span className="ic blue"><Megaphone size={20} aria-hidden /></span>
            <div className="bd">
              <h2>Meta Lead Ads (Facebook &amp; Instagram)</h2>
              <p>Sign in with Facebook, pick your Page, and every instant-form lead flows in within seconds. No API keys, no Zapier.</p>
            </div>
            <a href="/api/meta/leadgen/connect" className="ld3-fb">
              {metaPages.length > 0 ? "Connect another Page" : "Connect with Facebook"}
            </a>
          </div>
          <details className="ld3-help">
            <summary>Need help connecting?</summary>
            <ul>
              <li><b>No Facebook account?</b> Click Connect, then choose &quot;Create new account&quot; in the Facebook window. You will come straight back here afterwards, and Facebook is only used to pick your Page.</li>
              <li><b>Not the Page admin?</b> Ask the admin to open this screen and connect, or ask them to add you as an admin of the Page in Facebook first.</li>
              <li><b>Several Pages?</b> Pick the Pages you run ads from. Connect again any time to add more.</li>
              <li>Facebook never sees your PerfChat password, and you can disconnect a Page here whenever you like.</li>
            </ul>
          </details>
          {metaPages.length > 0 && (
            <div className="ld3-keys">
              {metaPages.map((s) => (
                <div key={s.id} className="ld3-key row">
                  <CheckCircle2 size={16} style={{ color: "var(--brand)" }} aria-hidden />
                  <div className="bd">
                    <b>{s.name}</b>
                    <small>
                      Page ID {s.meta_page_id}
                      {s.last_used_at ? ` · last lead ${new Date(s.last_used_at).toLocaleDateString("en-IN")}` : " · waiting for first lead"}
                    </small>
                  </div>
                  <button type="button" className="ld3-ib" onClick={() => handleDelete(s)} title="Disconnect Page" aria-label="Disconnect Page"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── 2. Click-to-WhatsApp ── */}
      <section className="ld3-src">
        <div className="ld3-sh">
          <span className="ic"><MessageCircle size={20} aria-hidden /></span>
          <div className="bd">
            <h2>Click-to-WhatsApp ads <span className="v3-chip ok">Automatic</span></h2>
            <p>Nothing to set up. When someone taps your Meta ad and messages you on WhatsApp, they are added to All leads with the ad they clicked.</p>
          </div>
        </div>
      </section>

      {/* ── 3. Website form / Google Ads ── */}
      <section className="ld3-src">
        <div className="ld3-sh">
          <span className="ic"><Globe size={20} aria-hidden /></span>
          <div className="bd">
            <h2>Website form, Google Ads &amp; other tools</h2>
            <p>Add one line of script to each website (HTML, PHP, WordPress, anything) and every form on it lands in All leads with where the visitor came from. Create one per website so you can tell them apart.</p>
          </div>
        </div>

        <div className="ld3-new">
          <label>Name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder='e.g. "Clinic website contact form"' />
          </label>
          <label>Website domain
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="clinic.com" />
          </label>
          <label>Type
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
              {KEY_SOURCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <Button onClick={handleCreate} disabled={creating}>
            {creating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            Create
          </Button>
        </div>

        <div className="ld3-note">
          <AlertCircle size={16} aria-hidden />
          <div>
            Adding the website domain locks the script to that site, so a copied key can&apos;t be used elsewhere. For Google Ads lead forms, Zapier/Make or a call-tracking provider, use the secret key instead: send to{" "}
            <code>{ingestUrl}</code> from a server with the key in an <code>x-api-key</code> header, and never put the secret key in browser JavaScript.
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="size-5 animate-spin" style={{ color: "var(--brand)" }} aria-hidden /></div>
        ) : keySources.length > 0 ? (
          <div className="ld3-keys">
            {keySources.map((s) => {
              const snippet = s.public_key
                ? `<script src="${scriptOrigin}/perfchat.js" data-key="${s.public_key}" async></script>`
                : null;
              return (
                <div key={s.id} className="ld3-key">
                  <div className="ld3-kh">
                    <div className="bd">
                      <b>{s.name}</b>
                      <small>
                        {KEY_SOURCE_TYPES.find((t) => t.value === s.source_type)?.label ?? s.source_type}
                        {s.allowed_domains && s.allowed_domains.length > 0 ? ` · ${s.allowed_domains.join(", ")}` : " · any domain"}
                        {s.last_used_at ? ` · last lead ${new Date(s.last_used_at).toLocaleDateString("en-IN")}` : " · no leads yet"}
                      </small>
                      {s.clicks_30d && (s.clicks_30d.call_click > 0 || s.clicks_30d.whatsapp_click > 0) && (
                        <small>Last 30 days: {s.clicks_30d.call_click} call taps · {s.clicks_30d.whatsapp_click} WhatsApp taps</small>
                      )}
                    </div>
                    <button type="button" className="ld3-btn" onClick={() => copy(`${s.id}-secret`, s.api_key, "Secret key")} title="Secret key for servers, Google Ads webhooks, Zapier">
                      {copiedId === `${s.id}-secret` ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} Secret key
                    </button>
                    <button type="button" className="ld3-ib" onClick={() => handleDelete(s)} title="Revoke" aria-label="Revoke key"><Trash2 size={15} /></button>
                  </div>
                  {snippet && (
                    <div className="ld3-script">
                      <code>{snippet}</code>
                      <button type="button" className="ld3-copy" onClick={() => copy(`${s.id}-snippet`, snippet, "Script")}>
                        {copiedId === `${s.id}-snippet` ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} Copy script
                      </button>
                      <p>
                        Paste before <code>&lt;/head&gt;</code>. WordPress: Insert Headers &amp; Footers plugin. Shopify: theme.liquid. Works with any form builder (Ninja Forms, CF7, WPForms, Elementor, custom PHP) as long as it asks for a phone or email. A WhatsApp button gets a short &quot;(Ref ...)&quot; added to its message so the chat keeps its ad source.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
