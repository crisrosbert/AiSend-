// src/lib/optin/can-message.ts
//
// ONE guard that every sender (single send, broadcast, automations,
// journeys, reminders, campaign agent) calls before a business message.
//
// Rules (WhatsApp Business Messaging Policy; "verify" against current Meta text):
//   - service reply (free text) : only inside the 24 h window; allowed even for
//                                 an opted-out contact because they wrote to us.
//   - marketing template        : contact MUST be explicitly opted in.
//   - utility template          : allowed unless the contact opted out.
//   - authentication template   : allowed (user-initiated code); not gated on marketing consent.
//   - unknown category          : treated as marketing (strictest).

import {
  isOptedIn,
  isOptedOut,
  toMessageCategory,
  type ConsentFields,
  type MessageCategory,
} from './consent'

export type CanMessageCode = 'OPTED_OUT' | 'NOT_OPTED_IN' | 'WINDOW_CLOSED'

export interface CanMessageResult {
  allowed: boolean
  code?: CanMessageCode
  reason?: string
}

export interface CanMessageOptions {
  category: MessageCategory | string | null | undefined
  /** True when the customer messaged us within the last 24 h. */
  inWindow?: boolean
}

export function canMessage(
  contact: ConsentFields | null | undefined,
  opts: CanMessageOptions,
): CanMessageResult {
  const category = toMessageCategory(opts.category as string)

  if (category === 'service') {
    // Free-text reply: window is the only gate. Opt-out does not block a reply
    // to a message the customer just sent us.
    if (!opts.inWindow) {
      return {
        allowed: false,
        code: 'WINDOW_CLOSED',
        reason: 'The 24-hour customer service window is closed. Send an approved template instead.',
      }
    }
    return { allowed: true }
  }

  if (category === 'authentication') return { allowed: true }

  if (isOptedOut(contact)) {
    return {
      allowed: false,
      code: 'OPTED_OUT',
      reason: 'Contact has opted out (replied STOP). Business-initiated messages are blocked.',
    }
  }

  if (category === 'marketing' && !isOptedIn(contact)) {
    return {
      allowed: false,
      code: 'NOT_OPTED_IN',
      reason: 'Marketing messages require recorded opt-in for this contact.',
    }
  }

  return { allowed: true }
}

export class CannotMessageError extends Error {
  code: CanMessageCode
  constructor(code: CanMessageCode, reason: string) {
    super(reason)
    this.name = 'CannotMessageError'
    this.code = code
  }
}

/** Throwing variant for call sites that prefer try/catch. */
export function assertCanMessage(
  contact: ConsentFields | null | undefined,
  opts: CanMessageOptions,
): void {
  const r = canMessage(contact, opts)
  if (!r.allowed) throw new CannotMessageError(r.code!, r.reason || 'Not allowed')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

function digitsOnly(s: string): string {
  return (s || '').replace(/\D/g, '')
}

/**
 * Load consent fields for a contact of one tenant, by contact id or phone.
 * Returns null when no contact row exists (a number we never stored).
 * `db` is any supabase client (service role for cron/webhook, session otherwise).
 */
export async function loadContactConsent(
  db: Db,
  userId: string,
  by: { contactId?: string | null; phone?: string | null },
): Promise<(ConsentFields & { id: string }) | null> {
  const cols = 'id, phone, opt_in_status, opted_out_at, opt_out_at'
  if (by.contactId) {
    const { data } = await db
      .from('contacts')
      .select(cols)
      .eq('user_id', userId)
      .eq('id', by.contactId)
      .maybeSingle()
    return data ?? null
  }
  if (by.phone) {
    const want = digitsOnly(by.phone)
    if (!want) return null
    // Exact-phone lookups first (cheap, indexed); fall back to the +/no-+ variants.
    const { data } = await db
      .from('contacts')
      .select(cols)
      .eq('user_id', userId)
      .in('phone', [by.phone, want, `+${want}`])
      .limit(5)
    const rows = (data ?? []) as Array<ConsentFields & { id: string; phone: string }>
    // If any matching row is opted out, treat the person as opted out.
    return rows.find((r) => isOptedOut(r)) ?? rows[0] ?? null
  }
  return null
}
