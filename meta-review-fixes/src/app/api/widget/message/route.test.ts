// Tenant-boundary tests for the public widget message endpoint.
// A caller must not be able to pair tenant B's agent_id with tenant A's
// org_id and have writes land in the wrong inbox.

import { describe, it, expect, vi, beforeEach } from 'vitest'

type Row = Record<string, unknown>
const state = {
  // widget_configs rows the fake DB holds
  configs: [] as Row[],
  writes: [] as string[],
}

function builder(table: string) {
  const filters: Record<string, unknown> = {}
  const b: Record<string, unknown> = {}
  const chain = () => b
  b.select = chain
  b.is = (k: string, v: unknown) => {
    filters[k] = v
    return b
  }
  b.ilike = chain
  b.eq = (k: string, v: unknown) => {
    filters[k] = v
    return b
  }
  b.maybeSingle = async () => {
    if (table === 'widget_configs') {
      const row = state.configs.find((c) =>
        Object.entries(filters).every(([k, v]) => (v === null ? c[k] == null : c[k] === v)),
      )
      return { data: row ?? null, error: null }
    }
    return { data: null, error: null }
  }
  b.single = async () => ({ data: null, error: null })
  b.insert = () => {
    state.writes.push(`insert:${table}`)
    return b
  }
  b.upsert = () => {
    state.writes.push(`upsert:${table}`)
    return b
  }
  b.update = () => {
    state.writes.push(`update:${table}`)
    return b
  }
  return b
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t: string) => builder(t) }),
}))
vi.mock('@/lib/agent/engine', () => ({
  runAgent: vi.fn(async () => {
    state.writes.push('runAgent')
    return { reply: 'hi' }
  }),
}))

import { POST } from './route'

function req(body: Record<string, unknown>) {
  return new Request('https://app.example.com/api/widget/message', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'
  state.writes = []
  state.configs = [
    { id: 'c-b', org_user_id: 'tenant-B', agent_id: 'agent-B', is_active: true },
  ]
})

describe('widget/message tenant boundary', () => {
  it("does not use another tenant's agent config and writes nothing", async () => {
    const res = await POST(
      req({ org_id: 'tenant-A', agent_id: 'agent-B', visitor_id: 'v1', message: 'hello' }),
    )
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.reply).toMatch(/not configured/i)
    expect(state.writes).toEqual([])
  })
})
