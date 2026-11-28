import { describe, expect, it } from 'vitest'
import { detectOptOutKeyword } from './opt-out'

describe('detectOptOutKeyword (whole-message matching)', () => {
  it.each(['stop', 'STOP', 'Stop.', ' stop! ', 'unsubscribe', 'cancel', 'end', 'quit', 'opt out', 'opt-out',
    'band karo', 'please stop', 'stop please', 'stop messaging me'])(
    'opts out on %j',
    (text) => {
      expect(detectOptOutKeyword(text).isOptOut).toBe(true)
    },
  )

  it.each([
    'stopped being rude',
    'stop being rude',
    'stoppage in the road',
    'cancel my order please',
    'end of the month works',
    'I will not stop by today',
    'when does the offer end',
    'yes',
    '',
    null,
  ])('does NOT opt out on %j', (text) => {
    expect(detectOptOutKeyword(text as string | null).isOptOut).toBe(false)
  })

  it('re-subscribes only on an explicit keyword', () => {
    for (const t of ['start', 'START', 'subscribe', 'unstop', 'opt in', 'optin']) {
      expect(detectOptOutKeyword(t).isOptIn).toBe(true)
    }
  })

  it('a plain yes / ha / haan / ok never re-subscribes', () => {
    for (const t of ['yes', 'Yes!', 'ha', 'haan', 'ok', 'sure', 'yes please']) {
      const r = detectOptOutKeyword(t)
      expect(r.isOptIn).toBe(false)
      expect(r.isOptOut).toBe(false)
    }
  })
})
