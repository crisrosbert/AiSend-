// src/lib/optin/manager.test.ts
// Tests the shipped behaviour of manager.ts: whole-message STOP/START keywords
// (see src/lib/opt-out.ts), the consent fields written together, and that
// ordinary text does no database work. @supabase/supabase-js is replaced by an
// in-memory fake.
import { describe, it, expect, vi, beforeEach } from 'vitest'

interface FakeState {
  contactStatus: string | null
  lastOutbound: string | null
  contactUpdates: Record<string, unknown>[]
  events: Record<string, unknown>[]
  queries: string[]
  /** errors returned (in order) by successive contact updates */
  updateErrors: ({ code?: string; message: string } | null)[]
}
const state: FakeState = {
  contactStatus: null,
  lastOutbound: null,
  contactUpdates: [],
  events: [],
  queries: [],
  updateErrors: [],
}

function builder(table: string) {
  let isUpdate = false
  let updatePatch: Record<string, unknown> | null = null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = {
    select: () => b,
    eq: () => b,
    in: () => b,
    order: () => b,
    limit: () => b,
    update: (patch: Record<string, unknown>) => {
      isUpdate = true
      updatePatch = patch
      return b
    },
    insert: async (row: Record<string, unknown>) => {
      if (table === 'optin_events') state.events.push(row)
      return { error: null }
    },
    maybeSingle: async () => {
      state.queries.push(table)
      if (table === 'contacts') return { data: { opt_in_status: state.contactStatus }, error: null }
      if (table === 'conversations') return { data: { id: 'conv-1' }, error: null }
      if (table === 'messages') {
        return { data: state.lastOutbound === null ? null : { content_text: state.lastOutbound }, error: null }
      }
      return { data: null, error: null }
    },
    // awaiting an update chain resolves like a promise
    then: (resolve: (v: unknown) => void) => {
      if (isUpdate && table === 'contacts' && updatePatch) {
        state.contactUpdates.push(updatePatch)
        resolve({ error: state.updateErrors.shift() ?? null })
        return
      }
      resolve({ error: null })
    },
  }
  return b
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t: string) => builder(t) }),
}))

import { detectConsentKeyword, handleInboundConsent, recordConsent } from './manager'

function run(text: string) {
  return handleInboundConsent({ userId: 'u1', contactId: 'c1', phone: '911234567890', inboundText: text })
}

beforeEach(() => {
  state.contactStatus = null
  state.lastOutbound = null
  state.contactUpdates = []
  state.events = []
  state.queries = []
  state.updateErrors = []
})

describe('detectConsentKeyword (whole message only)', () => {
  it('opt-out words, case and punctuation insensitive', () => {
    expect(detectConsentKeyword('stop')).toBe('opt_out')
    expect(detectConsentKeyword('STOP.')).toBe('opt_out')
    expect(detectConsentKeyword('please unsubscribe')).toBe('opt_out')
    expect(detectConsentKeyword('Stop sending')).toBe('opt_out')
  })

  it('Hinglish opt-out words from the shared list', () => {
    expect(detectConsentKeyword('ruko')).toBe('opt_out')
    expect(detectConsentKeyword('band karo')).toBe('opt_out')
  })

  it('a keyword inside a longer sentence is NOT a keyword', () => {
    expect(detectConsentKeyword('stop the booking')).toBeNull()
    expect(detectConsentKeyword('stopped being rude')).toBeNull()
    expect(detectConsentKeyword('ruko ruko mujhe ek minute do')).toBeNull()
    expect(detectConsentKeyword('please stop sending me the 5pm slot')).toBeNull()
  })

  it('explicit opt-in words are exact, and plain yes/ha never re-subscribe', () => {
    expect(detectConsentKeyword('START')).toBe('opt_in')
    expect(detectConsentKeyword('subscribe')).toBe('opt_in')
    for (const w of ['yes', 'ha', 'haan', 'ok']) expect(detectConsentKeyword(w)).toBeNull()
  })
})

describe('handleInboundConsent', () => {
  it('"stop" and "STOP." are opt-outs and are recorded', async () => {
    expect(await run('stop')).toBe(true)
    expect(state.events[0]).toMatchObject({ event: 'opt_out', source: 'whatsapp_reply', contact_id: 'c1' })
    state.events = []
    expect(await run('STOP.')).toBe(true)
    expect(state.events[0]).toMatchObject({ event: 'opt_out' })
  })

  it('"yes" never records an opt-in, whatever was asked before', async () => {
    state.lastOutbound = 'Acme Salon: reply YES to receive offers and updates on WhatsApp.'
    expect(await run('yes')).toBe(false)
    expect(state.events).toHaveLength(0)
    expect(state.contactUpdates).toHaveLength(0)
  })

  it('an explicit START records opt_in', async () => {
    expect(await run('start')).toBe(true)
    expect(state.events[0]).toMatchObject({ event: 'opt_in', source: 'whatsapp_reply' })
    expect(state.contactUpdates[0]).toMatchObject({ opt_in_status: 'opted_in' })
  })

  it('"stop the booking" is NOT an opt-out and does no database work', async () => {
    expect(await run('stop the booking')).toBe(false)
    expect(state.events).toHaveLength(0)
    expect(state.queries).toHaveLength(0)
  })

  it('ordinary text does no database work', async () => {
    expect(await run('what are your timings?')).toBe(false)
    expect(state.queries).toHaveLength(0)
    expect(state.contactUpdates).toHaveLength(0)
  })

  it('empty text is ignored', async () => {
    expect(await run('')).toBe(false)
  })
})

describe('consent fields are written together', () => {
  it('STOP writes opt_in_status, opt_out_at and opted_out_at (same timestamp) and the keyword', async () => {
    expect(await run('stop')).toBe(true)
    expect(state.contactUpdates).toHaveLength(1)
    const p = state.contactUpdates[0]
    expect(p.opt_in_status).toBe('opted_out')
    expect(typeof p.opt_out_at).toBe('string')
    expect(p.opted_out_at).toBe(p.opt_out_at)
    expect(p.opt_out_keyword).toBe('stop')
  })

  it('START clears both opt-out timestamps', async () => {
    expect(await run('start')).toBe(true)
    const p = state.contactUpdates[0]
    expect(p.opt_in_status).toBe('opted_in')
    expect(p.opt_out_at).toBeNull()
    expect(p.opted_out_at).toBeNull()
  })

  it('a failed opt-out write is never swallowed', async () => {
    state.updateErrors = [{ message: 'boom' }]
    await expect(
      recordConsent({ userId: 'u1', contactId: 'c1', event: 'opt_out', source: 'whatsapp_reply', keyword: 'stop' }),
    ).rejects.toThrow(/recordConsent failed/)
    expect(state.events).toHaveLength(0)
  })
})
