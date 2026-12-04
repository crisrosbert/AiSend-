// src/app/api/billing/webhook/route.ts
//
// Razorpay -> us, server to server. Safety net for the browser callback.
//
// Wallet top-ups and plans are normally applied by /api/billing/verify and
// /api/billing/subscribe/verify, which run when the customer's browser
// reports success. If the customer closes the tab, loses network or the
// callback fails after the money left, those never run: paid, nothing
// delivered. This webhook applies the same thing from Razorpay's side.
//
// Both paths are idempotent on the Razorpay payment id, so whichever
// arrives first wins and the second becomes a no-op.
//
// Setup (after Razorpay approval):
//   Razorpay Dashboard > Settings > Webhooks > Add
//     URL:    https://app.performancemktg.net/api/billing/webhook
//     Secret: any long random string -> Vercel env RAZORPAY_WEBHOOK_SECRET
//     Events: order.paid
//   Redeploy after adding the env var.

import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { bonusForAmount, getPlan } from '@/lib/billing/plans'

export const dynamic = 'force-dynamic'

function signatureOk(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function periodEnd(from: Date, cycle: string): Date {
  const end = new Date(from)
  if (cycle === 'yearly') end.setFullYear(end.getFullYear() + 1)
  else end.setMonth(end.getMonth() + 1)
  return end
}

interface OrderEntity {
  id?: string
  amount_paid?: number
  status?: string
  notes?: Record<string, string> | unknown[]
}
interface PaymentEntity {
  id?: string
  order_id?: string
}

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) {
    console.error('[billing/webhook] RAZORPAY_WEBHOOK_SECRET is not set')
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 })
  }

  // The signature covers the exact bytes Razorpay sent: read the raw text,
  // never a re-serialised JSON body.
  const raw = await req.text()
  const signature = req.headers.get('x-razorpay-signature') || ''
  if (!signature || !signatureOk(raw, signature, secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  let event: {
    event?: string
    payload?: {
      order?: { entity?: OrderEntity }
      payment?: { entity?: PaymentEntity }
    }
  }
  try {
    event = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }

  // Anything else is acknowledged so Razorpay stops retrying it.
  if (event.event !== 'order.paid') {
    return NextResponse.json({ ok: true, ignored: event.event ?? 'unknown' })
  }

  const order = event.payload?.order?.entity
  const payment = event.payload?.payment?.entity
  const paymentId = payment?.id
  const notes =
    order?.notes && !Array.isArray(order.notes) ? (order.notes as Record<string, string>) : {}

  if (!order?.id || !paymentId || order.status !== 'paid') {
    return NextResponse.json({ ok: true, ignored: 'incomplete' })
  }

  const amountInr = Number(order.amount_paid ?? 0) / 100
  const orgId = notes.org_id
  const userId = notes.user_id
  if (!orgId || !userId || !(amountInr > 0)) {
    // Not one of ours (no notes written by our order routes).
    return NextResponse.json({ ok: true, ignored: 'no-notes' })
  }

  const admin = supabaseAdmin()

  try {
    /* ── Wallet top-up ─────────────────────────────────────────────── */
    if (notes.kind === 'recharge') {
      const { data: already } = await admin
        .from('wallet_transactions')
        .select('id')
        .eq('org_id', orgId)
        .eq('reference_id', paymentId)
        .maybeSingle()
      if (already) return NextResponse.json({ ok: true, alreadyApplied: true })

      const bonus = bonusForAmount(amountInr)
      const { error } = await admin.rpc('add_credits', {
        p_org_id: orgId,
        p_user_id: userId,
        p_amount: amountInr,
        p_bonus: bonus,
        p_type: 'recharge',
        p_description: `Recharge ₹${amountInr}${bonus ? ` (+₹${bonus} bonus)` : ''}`,
        p_reference: paymentId,
      })
      if (error) {
        // 23505: the browser callback won the race (unique index on the
        // payment id). Fine. Anything else: 500 so Razorpay retries.
        if (error.code === '23505') return NextResponse.json({ ok: true, alreadyApplied: true })
        console.error('[billing/webhook] add_credits failed:', error.message)
        return NextResponse.json({ error: 'Could not apply' }, { status: 500 })
      }
      return NextResponse.json({ ok: true, applied: 'recharge' })
    }

    /* ── Plan purchase ─────────────────────────────────────────────── */
    if (notes.kind === 'subscription') {
      const plan = getPlan(notes.plan_id)
      if (!plan || plan.id !== notes.plan_id) {
        console.error(`[billing/webhook] unknown plan on payment ${paymentId}`)
        return NextResponse.json({ ok: true, ignored: 'unknown-plan' })
      }
      const cycle = notes.cycle === 'yearly' ? 'yearly' : 'monthly'
      const expected = cycle === 'yearly' ? plan.priceYearly : plan.priceMonthly
      if (amountInr !== expected) {
        console.error(
          `[billing/webhook] amount mismatch on ${paymentId}: paid ₹${amountInr}, ` +
            `${plan.id}/${cycle} costs ₹${expected}`,
        )
        return NextResponse.json({ ok: true, ignored: 'amount-mismatch' })
      }

      const { data: existing } = await admin
        .from('subscription_payments')
        .select('id')
        .eq('gateway_payment_id', paymentId)
        .maybeSingle()
      if (existing) return NextResponse.json({ ok: true, alreadyApplied: true })

      const start = new Date()
      const end = periodEnd(start, cycle)

      const { error: orgErr } = await admin
        .from('organizations')
        .update({
          plan_id: plan.id,
          plan_status: 'active',
          plan_renews_at: end.toISOString(),
        })
        .eq('id', orgId)
      if (orgErr) {
        console.error(
          `[billing/webhook] PAID BUT NOT ACTIVATED — payment ${paymentId}, org ${orgId}: ${orgErr.message}`,
        )
        return NextResponse.json({ error: 'Could not apply' }, { status: 500 })
      }

      const { error: payErr } = await admin.from('subscription_payments').insert({
        org_id: orgId,
        user_id: userId,
        plan_id: plan.id,
        amount: amountInr,
        currency: 'INR',
        status: 'paid',
        gateway: 'razorpay',
        gateway_payment_id: paymentId,
        gateway_order_id: order.id,
        period_start: start.toISOString(),
        period_end: end.toISOString(),
      })
      if (payErr) console.error('[billing/webhook] payment row not written:', payErr.message)

      return NextResponse.json({ ok: true, applied: 'subscription' })
    }

    return NextResponse.json({ ok: true, ignored: 'other-kind' })
  } catch (err) {
    console.error('[billing/webhook] failed:', err)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
