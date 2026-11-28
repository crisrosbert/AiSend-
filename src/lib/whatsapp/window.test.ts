import { describe, expect, it } from 'vitest'
import { SERVICE_WINDOW_MS, isWithinServiceWindow } from './window'

const NOW = Date.parse('2026-11-28T12:00:00Z')

describe('isWithinServiceWindow', () => {
  it('is open within 24 hours of the last inbound message', () => {
    expect(isWithinServiceWindow('2026-11-28T11:59:00Z', NOW)).toBe(true)
    expect(isWithinServiceWindow(new Date(NOW - SERVICE_WINDOW_MS + 1000), NOW)).toBe(true)
  })

  it('is closed after 24 hours', () => {
    expect(isWithinServiceWindow(new Date(NOW - SERVICE_WINDOW_MS - 1000), NOW)).toBe(false)
    expect(isWithinServiceWindow('2026-11-26T12:00:00Z', NOW)).toBe(false)
  })

  it('is closed when there has never been an inbound message or the value is invalid', () => {
    expect(isWithinServiceWindow(null, NOW)).toBe(false)
    expect(isWithinServiceWindow(undefined, NOW)).toBe(false)
    expect(isWithinServiceWindow('not a date', NOW)).toBe(false)
  })
})
