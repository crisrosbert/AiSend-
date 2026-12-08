import { describe, it, expect } from 'vitest'
import { countRecipients, matchesFilter, failureCode, explainFailure, recipientsToCsv } from './recipient-summary'

describe('countRecipients', () => {
  it('counts the ladder cumulatively', () => {
    const c = countRecipients([
      { status: 'replied' }, { status: 'read' }, { status: 'delivered' },
      { status: 'sent' }, { status: 'failed' }, { status: 'pending' },
    ])
    expect(c).toMatchObject({ total: 6, sent: 4, delivered: 3, read: 2, replied: 1, failed: 1, pending: 1, inTransit: 1 })
  })
})

describe('matchesFilter', () => {
  it('read includes replied; delivered includes read', () => {
    expect(matchesFilter('replied', 'read')).toBe(true)
    expect(matchesFilter('read', 'delivered')).toBe(true)
    expect(matchesFilter('sent', 'delivered')).toBe(false)
    expect(matchesFilter('failed', 'failed')).toBe(true)
  })
})

describe('failure text', () => {
  it('finds codes in the formats we store', () => {
    expect(failureCode('Billing issue (code 131042)')).toBe('131042')
    expect(failureCode('(#131049) Message undeliverable')).toBe('131049')
    expect(failureCode('Unknown error')).toBeNull()
  })
  it('explains known codes and falls back to the raw text', () => {
    expect(explainFailure('x (code 131042)')).toMatch(/payment method/)
    expect(explainFailure('Something odd')).toBe('Something odd')
    expect(explainFailure(null)).toMatch(/No reason/)
  })
})

describe('recipientsToCsv', () => {
  it('quotes commas and neutralises formulas', () => {
    const csv = recipientsToCsv([{ name: '=cmd, x', phone: '919876543210', status: 'read' }])
    expect(csv.split('\r\n')[1]).toBe('"\'=cmd, x",919876543210,read,,,,,')
  })
})
