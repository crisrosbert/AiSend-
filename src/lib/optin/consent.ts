// src/lib/optin/consent.ts
//
// SINGLE SOURCE OF TRUTH for how consent is written to and read from the
// `contacts` table. Pure (no imports, no I/O) so it is safe in client
// components, API routes, cron jobs and tests.
//
// Column model (see supabase/migrations/011_consent_and_opt_out.sql):
//   opt_in_status   'opted_in' | 'opted_out' | 'pending' | 'unknown'   (authoritative)
//   opt_in_source   where consent came from ('csv_import', 'manual_add', 'whatsapp_reply', ...)
//   opt_in_at       when consent was recorded
//   opt_in_proof    free-text attestation shown to the user at capture time
//   opt_out_at      when they opted out (legacy name, kept in sync)
//   opted_out_at    when they opted out (name the UI reads, kept in sync)
//   opt_out_keyword the keyword that triggered it, or 'MANUAL'
//
// Never write these columns by hand elsewhere; use the builders below so
// the pair of opt-out timestamps can never disagree again.

export const CONSENT_ATTESTATION_LABEL =
  'I confirm these contacts opted in to receive WhatsApp messages from my business'

export type OptInStatus = 'opted_in' | 'opted_out' | 'pending' | 'unknown'

export type OptInSource =
  | 'csv_import'
  | 'manual_add'
  | 'whatsapp_reply'
  | 'manual_reopt_in'
  | 'api'
  | string

/** Fields written on a contact when the owner attests consent at capture time. */
export function buildOptInFields(
  source: OptInSource,
  now: Date = new Date(),
  proof: string = CONSENT_ATTESTATION_LABEL,
) {
  return {
    opt_in_status: 'opted_in' as const,
    opt_in_source: source,
    opt_in_at: now.toISOString(),
    opt_in_proof: proof,
    opt_out_at: null,
    opted_out_at: null,
    opt_out_keyword: null,
  }
}

/** Fields written when a contact opts out (keyword reply or manual). */
export function buildOptOutFields(keyword: string | null, now: Date = new Date()) {
  const iso = now.toISOString()
  return {
    opt_in_status: 'opted_out' as const,
    opt_out_at: iso,
    opted_out_at: iso,
    opt_out_keyword: keyword,
  }
}

export interface ConsentFields {
  opt_in_status?: string | null
  opted_out_at?: string | null
  opt_out_at?: string | null
}

/** True if ANY opt-out marker is present (status or either timestamp). */
export function isOptedOut(c: ConsentFields | null | undefined): boolean {
  if (!c) return false
  return c.opt_in_status === 'opted_out' || !!c.opted_out_at || !!c.opt_out_at
}

/** True only for an explicit opt-in that has not since been revoked. */
export function isOptedIn(c: ConsentFields | null | undefined): boolean {
  if (!c) return false
  return c.opt_in_status === 'opted_in' && !isOptedOut(c)
}

export type MessageCategory = 'marketing' | 'utility' | 'authentication' | 'service'

/** Normalise a template/category string from Meta or the DB. Unknown => marketing (strictest). */
export function toMessageCategory(raw: string | null | undefined): MessageCategory {
  const v = (raw || '').toString().trim().toLowerCase()
  if (v === 'utility') return 'utility'
  if (v === 'authentication') return 'authentication'
  if (v === 'service') return 'service'
  return 'marketing'
}
