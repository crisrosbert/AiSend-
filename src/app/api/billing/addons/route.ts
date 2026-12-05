// src/app/api/billing/addons/route.ts
//
// Starts buying an add-on. Creates a Razorpay order for the add-on's price; the
// add-on is switched on only by /api/billing/addons/verify once Razorpay confirms
// the money arrived. Nothing the browser sends here grants anything.
//
// Body:    { addon_id, cycle: 'monthly' | 'yearly' }
// Returns: { mode: 'razorpay', order, keyId, addon: { id, name, price, cycle } }

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { addonPrice, getAddon } from '@/lib/billing/addons'
import { createOrder, isRazorpayEnabled, isTestMode } from '@/lib/billing/razorpay'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authErr } = await supabase.auth.getUser()
    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const addon = getAddon(typeof body?.addon_id === 'string' ? body.addon_id : '')
    const cycle = body?.cycle === 'yearly' ? 'yearly' : 'monthly'
    if (!addon) {
      return NextResponse.json({ error: 'Unknown add-on' }, { status: 400 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('org_id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!profile?.org_id) {
      return NextResponse.json({ error: 'No organization' }, { status: 400 })
    }

    if (!isRazorpayEnabled()) {
      console.error('[billing/addons] add-on requested but Razorpay is not configured')
      return NextResponse.json(
        { error: 'Payments are not available right now. Please contact support.' },
        { status: 503 },
      )
    }

    // Price comes from the catalogue, never from the request.
    const price = addonPrice(addon, cycle === 'yearly')

    const order = await createOrder({
      amountInr: price,
      receipt: `addon_${addon.id}_${Date.now()}`,
      // Read back by addons/verify so one add-on's payment cannot switch on another.
      notes: {
        kind: 'addon',
        org_id: profile.org_id,
        user_id: user.id,
        addon_id: addon.id,
        cycle,
      },
    })

    return NextResponse.json({
      mode: 'razorpay',
      order,
      keyId: process.env.RAZORPAY_KEY_ID,
      testMode: isTestMode(),
      addon: { id: addon.id, name: addon.name, price, cycle },
    })
  } catch (err) {
    console.error('[billing/addons] failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 },
    )
  }
}
