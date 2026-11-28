import { describe, expect, it } from 'vitest'
import { mapTemplateStatus } from './template-status'

describe('mapTemplateStatus', () => {
  it('does not report PAUSED / FLAGGED / DISABLED as Rejected', () => {
    expect(mapTemplateStatus('PAUSED')).toBe('Paused')
    expect(mapTemplateStatus('FLAGGED')).toBe('Flagged')
    expect(mapTemplateStatus('DISABLED')).toBe('Disabled')
  })
  it('keeps the basics', () => {
    expect(mapTemplateStatus('APPROVED')).toBe('Approved')
    expect(mapTemplateStatus('REJECTED')).toBe('Rejected')
    expect(mapTemplateStatus('PENDING')).toBe('Pending')
    expect(mapTemplateStatus('in_appeal')).toBe('Pending')
    expect(mapTemplateStatus(undefined)).toBe('Pending')
  })
})
