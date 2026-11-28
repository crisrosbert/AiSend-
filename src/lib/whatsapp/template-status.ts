// src/lib/whatsapp/template-status.ts
//
// Maps Meta's template status / event strings to our message_templates.status.
// PAUSED / FLAGGED / DISABLED are NOT "Rejected" (A-20): a rejected template
// never worked, whereas a paused/flagged/disabled one was approved and is now
// restricted for quality reasons. Reporting them as Rejected misleads users.
//
// Requires migration 011 to widen the status CHECK constraint.

export type LocalTemplateStatus =
  | 'Draft'
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Paused'
  | 'Flagged'
  | 'Disabled'

/** Statuses from which a template may still be sent. FLAGGED stays sendable (warning state). */
export const SENDABLE_TEMPLATE_STATUSES: LocalTemplateStatus[] = ['Approved', 'Flagged']

export function mapTemplateStatus(meta: string | null | undefined): LocalTemplateStatus {
  switch ((meta ?? '').toUpperCase()) {
    case 'APPROVED':
    case 'REINSTATED':
      return 'Approved'
    case 'REJECTED':
      return 'Rejected'
    case 'PAUSED':
      return 'Paused'
    case 'FLAGGED':
      return 'Flagged'
    case 'DISABLED':
    case 'PENDING_DELETION':
    case 'DELETED':
      return 'Disabled'
    case 'PENDING':
    case 'IN_APPEAL':
      return 'Pending'
    default:
      return 'Pending'
  }
}
