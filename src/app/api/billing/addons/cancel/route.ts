// src/app/api/billing/addons/cancel/route.ts
//
// Turns an add-on off at the end of the period that was already paid for. It keeps
// working until then; no refund is issued and nothing is charged again.
//
// Body: { addon_id }

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAddon } from '@/lib/billing/addons'
import { supabaseAdmin } from '@/lib/automations/admin-client'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json().catch(() => ({}))
    const addon = getAddon(typeof body?.addon_id === 'string' ? body.addon_id : '')
    if (!addon) return NextResponse.json({ error: 'Unknown add-on' }, { status: 400 })

    const { data: profile } = await supabase
      .from('profiles')
      .select('org_id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!profile?.org_id) return NextResponse.json({ error: 'No organization' }, { status: 400 })

    const { data, error } = await supabaseAdmin()
      .from('org_addons')
      .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
      .eq('org_id', profile.org_id)
      .eq('addon_id', addon.id)
      .eq('status', 'active')
      .select('period_end')
      .maybeSingle()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!data) return NextResponse.json({ error: 'This add-on is not active.' }, { status: 404 })

    return NextResponse.json({ success: true, endsAt: data.period_end })
  } catch (err) {
    console.error('[addons/cancel] failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 },
    )
  }
}
