import { describe, expect, it } from 'vitest'
import { extractMetaErrorCode, mapMetaError } from './meta-errors'

describe('mapMetaError', () => {
  it('maps 131047 to WINDOW_CLOSED (409)', () => {
    const m = mapMetaError(Object.assign(new Error('x'), { code: 131047 }))
    expect(m.appCode).toBe('WINDOW_CLOSED')
    expect(m.httpStatus).toBe(409)
    expect(m.userMessage).toMatch(/24-hour/)
  })
  it('maps 131026, 131049, 131056', () => {
    expect(mapMetaError({ code: 131026 }).appCode).toBe('UNDELIVERABLE')
    expect(mapMetaError({ code: 131049 }).appCode).toBe('NOT_DELIVERED_BY_META')
    expect(mapMetaError({ code: 131056 }).appCode).toBe('PAIR_RATE_LIMIT')
  })
  it('maps 190 to TOKEN_INVALID and asks for a reconnect', () => {
    const m = mapMetaError({ code: 190 })
    expect(m.appCode).toBe('TOKEN_INVALID')
    expect(m.needsReconnect).toBe(true)
  })
  it('reads the code out of a "(#131047)" message when no numeric code is attached', () => {
    expect(extractMetaErrorCode(new Error('(#131047) Re-engagement message'))).toBe(131047)
  })
  it('passes unknown errors through unchanged', () => {
    const m = mapMetaError(new Error('boom'))
    expect(m.appCode).toBe('META_ERROR')
    expect(m.userMessage).toBe('boom')
    expect(m.needsReconnect).toBe(false)
  })
})
