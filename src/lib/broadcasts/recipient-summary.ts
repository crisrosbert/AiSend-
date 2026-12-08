// Numbers and wording for the campaign detail page.
//
// Recipient status is a ladder: pending -> sent -> delivered -> read -> replied
// (or failed). A "read" recipient was also delivered, and a "replied" one was
// also read, so the headline counts are cumulative, matching the Delivery and
// Read bars on the Campaigns list.

export type RecipientFilter = 'all' | 'delivered' | 'read' | 'replied' | 'failed' | 'pending'

export interface RecipientLike {
  status: string
}

export interface RecipientCounts {
  total: number
  /** Accepted by WhatsApp: sent, delivered, read or replied. */
  sent: number
  delivered: number
  read: number
  replied: number
  failed: number
  /** Not sent yet. */
  pending: number
  /** Sent, but no delivery confirmation yet and not failed. */
  inTransit: number
}

export function countRecipients(rows: RecipientLike[]): RecipientCounts {
  const c: RecipientCounts = { total: rows.length, sent: 0, delivered: 0, read: 0, replied: 0, failed: 0, pending: 0, inTransit: 0 }
  for (const r of rows) {
    switch (r.status) {
      case 'replied': c.replied++; c.read++; c.delivered++; c.sent++; break
      case 'read': c.read++; c.delivered++; c.sent++; break
      case 'delivered': c.delivered++; c.sent++; break
      case 'sent': c.sent++; c.inTransit++; break
      case 'failed': c.failed++; break
      default: c.pending++
    }
  }
  return c
}

/** Does this recipient belong under the chosen filter tab? */
export function matchesFilter(status: string, filter: RecipientFilter): boolean {
  switch (filter) {
    case 'all': return true
    case 'delivered': return ['delivered', 'read', 'replied'].includes(status)
    case 'read': return ['read', 'replied'].includes(status)
    case 'replied': return status === 'replied'
    case 'failed': return status === 'failed'
    case 'pending': return status === 'pending' || status === 'sent'
  }
}

const FAILURE_HINTS: Record<string, string> = {
  '131049': 'WhatsApp limited this marketing message for this person. It often happens with people who have not chatted with you before.',
  '131042': 'Billing problem on your WhatsApp Business account. Add or fix the payment method in Meta Business Suite.',
  '131026': 'This number cannot receive the message. It may not be on WhatsApp.',
  '131053': 'WhatsApp could not load the header image or video. Check the file is a public JPEG/PNG or MP4 link.',
  '131030': 'This number is not on the allowed list of your test number.',
  '131047': 'More than 24 hours since this person last messaged you, so only an approved template can be sent.',
  '130429': 'Sending too fast. WhatsApp slowed this number down.',
  '132000': 'The template needs a value that was not filled in.',
  '132001': 'The template or its language was not found. Sync templates and retry.',
  '132012': 'A template value or header did not match what WhatsApp approved.',
}

/** Pulls a Meta error code out of whatever text we stored, if there is one. */
export function failureCode(message: string | null | undefined): string | null {
  if (!message) return null
  const m = message.match(/code\s*#?(\d{5,6})|\(#?(\d{5,6})\)|#(\d{5,6})/i)
  return m ? (m[1] ?? m[2] ?? m[3] ?? null) : null
}

/** A plain-language reason for a failed recipient. */
export function explainFailure(message: string | null | undefined): string {
  const code = failureCode(message)
  if (code && FAILURE_HINTS[code]) return FAILURE_HINTS[code]
  return (message ?? '').trim() || 'WhatsApp did not deliver this message. No reason was reported.'
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  // Neutralise spreadsheet formulas in user-controlled text.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export interface RecipientExportRow {
  name: string | null
  phone: string | null
  status: string
  sent_at?: string | null
  delivered_at?: string | null
  read_at?: string | null
  replied_at?: string | null
  error_message?: string | null
}

export function recipientsToCsv(rows: RecipientExportRow[]): string {
  const head = ['Name', 'Phone', 'Status', 'Sent at', 'Delivered at', 'Read at', 'Replied at', 'Failure reason']
  const lines = rows.map((r) =>
    [
      r.name,
      r.phone,
      r.status,
      r.sent_at,
      r.delivered_at,
      r.read_at,
      r.replied_at,
      r.status === 'failed' ? explainFailure(r.error_message) : '',
    ].map(csvCell).join(','),
  )
  return [head.join(','), ...lines].join('\r\n')
}
