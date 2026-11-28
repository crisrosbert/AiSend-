import { describe, expect, it } from 'vitest'
import { debugTokenGrantsWaba, validateSignupIds } from './signup-validate'

const APP = '123456789'
const WABA = '1000000000001'
const PHONE = '2000000000002'

const good = {
  is_valid: true,
  app_id: APP,
  granular_scopes: [{ scope: 'whatsapp_business_management', target_ids: [WABA] }],
}

describe('debugTokenGrantsWaba', () => {
  it('accepts a token whose granular_scopes include the WABA', () => {
    expect(debugTokenGrantsWaba(good, WABA, APP).ok).toBe(true)
  })
  it('rejects a WABA that is not in target_ids', () => {
    expect(debugTokenGrantsWaba(good, '999999999', APP).ok).toBe(false)
  })
  it('rejects invalid tokens and tokens of another app', () => {
    expect(debugTokenGrantsWaba({ ...good, is_valid: false }, WABA, APP).ok).toBe(false)
    expect(debugTokenGrantsWaba({ ...good, app_id: '1' }, WABA, APP).ok).toBe(false)
    expect(debugTokenGrantsWaba(undefined, WABA, APP).ok).toBe(false)
  })
  it('ignores target_ids of other scopes', () => {
    const other = { ...good, granular_scopes: [{ scope: 'business_management', target_ids: [WABA] }] }
    expect(debugTokenGrantsWaba(other, WABA, APP).ok).toBe(false)
  })
})

function fakeFetch(phones: string[], debug: unknown = { data: good }): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url)
    if (u.includes('/debug_token')) return new Response(JSON.stringify(debug), { status: 200 })
    return new Response(JSON.stringify({ data: phones.map((id) => ({ id })) }), { status: 200 })
  }) as typeof fetch
}

const base = { accessToken: 't', appId: APP, appSecret: 's', wabaId: WABA, phoneNumberId: PHONE, graphBase: 'https://graph.example/v24.0' }

describe('validateSignupIds', () => {
  it('accepts when the phone number belongs to the WABA', async () => {
    const r = await validateSignupIds({ ...base, fetchFn: fakeFetch([PHONE]) })
    expect(r.ok).toBe(true)
  })
  it('rejects a phone number that is not on the WABA (inbound-hijack attempt)', async () => {
    const r = await validateSignupIds({ ...base, fetchFn: fakeFetch(['3000000000003']) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.status).toBe(403)
  })
  it('rejects non-numeric ids before any network call', async () => {
    const r = await validateSignupIds({ ...base, wabaId: '1/../x', fetchFn: fakeFetch([PHONE]) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.status).toBe(400)
  })
  it('rejects when debug_token does not grant the WABA', async () => {
    const r = await validateSignupIds({
      ...base,
      fetchFn: fakeFetch([PHONE], { data: { ...good, granular_scopes: [] } }),
    })
    expect(r.ok).toBe(false)
  })
})
