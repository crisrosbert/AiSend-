// src/app/api/billing/addons/verify/route.ts
//
// Switches an add-on on, and is the only thing that can. Same safety rules as
// /api/billing/subscribe/verify: the add-on, the org and the amount are read from
// the ORDER's own notes (written server-side when the order was created), never
// from this request.
//
// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { addonPrice, getAddon } from '@/lib/billing/addons'
import { confirmPayment, isRazorpayEnabled } from '@/lib/billing/razorpay'
import { supabaseAdmin } from '@/lib/automations/admin-client'

export const dynamic = 'force-dynamic'

function periodEnd(from: Date, cycle: string): Date {
  const end = new Date(from)
  if (cycle === 'yearly') end.setFullYear(end.getFullYear() + 1)
  else end.setMonth(end.getMonth() + 1)
  return end
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!isRazorpayEnabled()) {
      return NextResponse.json({ error: 'Payment gateway not configured' }, { status: 500 })
    }

    const body = await req.json().catch(() => ({}))

    let payment
    try {
      payment = await confirmPayment(body)
    } catch (err) {
      console.warn('[addons/verify] rejected:', err instanceof Error ? err.message : err)
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Payment verification failed' },
        { status: 400 },
      )
    }

    const notes = payment.notes

    // Must be an add-on payment (a plan or wallet payment is also validly signed).
    if (notes.kind !== 'addon') {
      return NextResponse.json({ error: 'This payment was not for an add-on.' }, { status: 400 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('org_id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!profile?.org_id) {
      return NextResponse.json({ error: 'No organization' }, { status: 400 })
    }
    if (notes.org_id !== profile.org_id) {
      console.warn(`[addons/verify] org mismatch: order ${notes.org_id} vs caller ${profile.org_id}`)
      return NextResponse.json({ error: 'This payment belongs to another account.' }, { status: 403 })
    }

    const addon = getAddon(notes.addon_id)
    if (!addon) {
      return NextResponse.json({ error: 'Unknown add-on on this payment.' }, { status: 400 })
    }

    const cycle = notes.cycle === 'yearly' ? 'yearly' : 'monthly'
    const expected = addonPrice(addon, cycle === 'yearly')
    if (payment.amountInr !== expected) {
      console.error(`[addons/verify] amount mismatch: paid ₹${payment.amountInr}, ${addon.id}/${cycle} costs ₹${expected}`)
      return NextResponse.json(
        { error: 'The amount paid does not match this add-on. Please contact support.' },
        { status: 400 },
      )
    }

    const admin = supabaseAdmin()

    // Already applied? A refresh or a retried callback replays the same payment id.
    const { data: dupe } = await admin
      .from('org_addons')
      .select('id')
      .eq('gateway_payment_id', payment.paymentId)
      .maybeSingle()
    if (dupe) {
      return NextResponse.json({ success: true, addon: addon.id, alreadyApplied: true })
    }

    // Buying again before it ends extends from the current end date, so no days are lost.
    const { data: existing } = await admin
      .from('org_addons')
      .select('period_end, status')
      .eq('org_id', profile.org_id)
      .eq('addon_id', addon.id)
      .maybeSingle()

    const now = new Date()
    const runningUntil = existing && existing.status === 'active' ? new Date(existing.period_end) : null
    const start = runningUntil && runningUntil > now ? runningUntil : now
    const end = periodEnd(start, cycle)

    const { error } = await admin.from('org_addons').upsert(
      {
        org_id: profile.org_id,
        addon_id: addon.id,
        status: 'active',
        cycle,
        amount: payment.amountInr,
        period_start: start.toISOString(),
        period_end: end.toISOString(),
        cancel_at_period_end: false,
        gateway: 'razorpay',
        gateway_order_id: payment.orderId,
        gateway_payment_id: payment.paymentId,
        updated_at: now.toISOString(),
      },
      { onConflict: 'org_id,addon_id' },
    )

    if (error) {
      // Money taken, add-on not switched on. Loud, because this needs a human today.
      console.error(
        `[addons/verify] PAID BUT NOT ACTIVATED — payment ${payment.paymentId}, ` +
          `org ${profile.org_id}, addon ${addon.id}: ${error.message}`,
      )
      return NextResponse.json(
        {
          error:
            'Your payment succeeded but the add-on could not be activated. ' +
            'Contact support with this reference: ' + payment.paymentId,
        },
        { status: 500 },
      )
    }

    return NextResponse.json({ success: true, addon: addon.id, cycle, activeUntil: end.toISOString() })
  } catch (err) {
    console.error('[addons/verify] failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 },
    )
  }
}
