import { describe, expect, it } from 'vitest'
import { assertCanMessage, canMessage, CannotMessageError } from './can-message'

const optedIn = { opt_in_status: 'opted_in' }
const unknown = { opt_in_status: 'unknown' }
const optedOut = { opt_in_status: 'opted_out', opted_out_at: '2026-01-01T00:00:00Z' }
const legacyOptedOut = { opt_in_status: 'opted_in', opt_out_at: '2026-01-01T00:00:00Z' }

describe('canMessage', () => {
  it('marketing requires explicit opt-in', () => {
    expect(canMessage(optedIn, { category: 'marketing' }).allowed).toBe(true)
    const r = canMessage(unknown, { category: 'marketing' })
    expect(r.allowed).toBe(false)
    expect(r.code).toBe('NOT_OPTED_IN')
    expect(canMessage(null, { category: 'Marketing' }).code).toBe('NOT_OPTED_IN')
  })

  it('an unknown category is treated as marketing', () => {
    expect(canMessage(unknown, { category: undefined }).allowed).toBe(false)
  })

  it('utility templates are allowed for existing (untagged) contacts', () => {
    expect(canMessage(unknown, { category: 'utility' }).allowed).toBe(true)
    expect(canMessage(null, { category: 'UTILITY' }).allowed).toBe(true)
  })

  it('opted-out contacts are blocked for marketing AND utility templates', () => {
    expect(canMessage(optedOut, { category: 'marketing' }).code).toBe('OPTED_OUT')
    expect(canMessage(optedOut, { category: 'utility' }).code).toBe('OPTED_OUT')
  })

  it('either opt-out column alone blocks (A-14)', () => {
    expect(canMessage(legacyOptedOut, { category: 'utility' }).code).toBe('OPTED_OUT')
  })

  it('in-window service replies are allowed, even to an opted-out contact', () => {
    expect(canMessage(optedOut, { category: 'service', inWindow: true }).allowed).toBe(true)
  })

  it('service replies outside the window are blocked with WINDOW_CLOSED', () => {
    const r = canMessage(optedIn, { category: 'service', inWindow: false })
    expect(r.allowed).toBe(false)
    expect(r.code).toBe('WINDOW_CLOSED')
  })

  it('assertCanMessage throws a typed error', () => {
    expect(() => assertCanMessage(optedOut, { category: 'marketing' })).toThrow(CannotMessageError)
    expect(() => assertCanMessage(optedIn, { category: 'marketing' })).not.toThrow()
  })
})
