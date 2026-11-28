import { describe, expect, it } from 'vitest'
import {
  CONSENT_ATTESTATION_LABEL,
  buildOptInFields,
  buildOptOutFields,
  isOptedIn,
  isOptedOut,
  toMessageCategory,
} from './consent'
import { detectConsentKeyword } from './manager'

const NOW = new Date('2026-11-28T10:00:00.000Z')

describe('consent field builders (single source of truth)', () => {
  it('opt-in records status, source, time and the attestation text, and clears opt-out markers', () => {
    expect(buildOptInFields('csv_import', NOW)).toEqual({
      opt_in_status: 'opted_in',
      opt_in_source: 'csv_import',
      opt_in_at: '2026-11-28T10:00:00.000Z',
      opt_in_proof: CONSENT_ATTESTATION_LABEL,
      opt_out_at: null,
      opted_out_at: null,
      opt_out_keyword: null,
    })
  })

  it('opt-out writes status AND both timestamps together', () => {
    const f = buildOptOutFields('stop', NOW)
    expect(f.opt_in_status).toBe('opted_out')
    expect(f.opt_out_at).toBe('2026-11-28T10:00:00.000Z')
    expect(f.opted_out_at).toBe(f.opt_out_at)
    expect(f.opt_out_keyword).toBe('stop')
  })

  it('the attestation wording matches what the UI shows', () => {
    expect(CONSENT_ATTESTATION_LABEL).toBe(
      'I confirm these contacts opted in to receive WhatsApp messages from my business',
    )
  })
})

describe('isOptedOut / isOptedIn', () => {
  it('any single opt-out marker means opted out', () => {
    expect(isOptedOut({ opt_in_status: 'opted_out' })).toBe(true)
    expect(isOptedOut({ opted_out_at: '2026-01-01' })).toBe(true)
    expect(isOptedOut({ opt_out_at: '2026-01-01' })).toBe(true)
    expect(isOptedOut({ opt_in_status: 'unknown' })).toBe(false)
    expect(isOptedOut(null)).toBe(false)
  })

  it('opted_in is revoked by a later opt-out marker', () => {
    expect(isOptedIn({ opt_in_status: 'opted_in' })).toBe(true)
    expect(isOptedIn({ opt_in_status: 'opted_in', opted_out_at: '2026-01-01' })).toBe(false)
    expect(isOptedIn({ opt_in_status: 'unknown' })).toBe(false)
    expect(isOptedIn(undefined)).toBe(false)
  })
})

describe('toMessageCategory', () => {
  it('maps case-insensitively and defaults unknown to marketing', () => {
    expect(toMessageCategory('UTILITY')).toBe('utility')
    expect(toMessageCategory('Authentication')).toBe('authentication')
    expect(toMessageCategory('Marketing')).toBe('marketing')
    expect(toMessageCategory(undefined)).toBe('marketing')
    expect(toMessageCategory('something else')).toBe('marketing')
  })
})

describe('detectConsentKeyword (inbound webhook)', () => {
  it('STOP opts out; "stopped being rude" does not', () => {
    expect(detectConsentKeyword('STOP')).toBe('opt_out')
    expect(detectConsentKeyword('stopped being rude')).toBeNull()
  })
  it('only START / SUBSCRIBE / UNSTOP re-subscribe; a plain yes does not', () => {
    expect(detectConsentKeyword('START')).toBe('opt_in')
    expect(detectConsentKeyword('subscribe')).toBe('opt_in')
    expect(detectConsentKeyword('unstop')).toBe('opt_in')
    expect(detectConsentKeyword('yes')).toBeNull()
    expect(detectConsentKeyword('ha')).toBeNull()
    expect(detectConsentKeyword('haan')).toBeNull()
  })
})
