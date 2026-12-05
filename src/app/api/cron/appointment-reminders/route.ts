// src/app/api/cron/appointment-reminders/route.ts
//
// Scheduled job — sends WhatsApp reminders for upcoming appointments.
// Runs via Vercel Cron (configure in vercel.json). Sends:
//   - a 24-hour-before reminder
//   - a 1-hour-before reminder
// Each sent once (tracked by reminder_24h_sent / reminder_1h_sent).
//
// Secured by a CRON_SECRET so only Vercel Cron can trigger it.
//
// A-12: reminders are business-initiated and usually fall OUTSIDE the 24 h
// customer-service window, so they are sent ONLY as an approved UTILITY
// TEMPLATE, never as free text. Configure the template names (they must exist
// and be APPROVED in each tenant's WhatsApp account / Templates screen):
//
//   APPOINTMENT_REMINDER_TEMPLATE_24H   e.g. appointment_reminder_24h
//   APPOINTMENT_REMINDER_TEMPLATE_1H    e.g. appointment_reminder_1h
//
// Both templates take 3 body variables, in order:
//   {{1}} customer name   {{2}} service   {{3}} date/time text
//
// If a template name is not configured, or the tenant has no APPROVED
// template with that name, the reminder is SKIPPED and logged (the
// appointment stays visible in the dashboard). Opted-out contacts are skipped.

import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendTemplateMessage } from '@/lib/whatsapp/meta-api'
import { decrypt } from '@/lib/whatsapp/encryption'
import { verifyCron } from '@/lib/cron/auth'
import { canMessage, loadContactConsent } from '@/lib/optin/can-message'
import { mapMetaError, markDisconnectedOnAuthError } from '@/lib/whatsapp/meta-errors'
import { getOrgIdForUser, getSpendableBalance, priceForCategory, deductCredits } from '@/lib/billing/credits'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null
function db() {
  if (!_client) {
    _client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
  }
  return _client
}

export async function GET(req: Request) {
  // Verify this is called by Vercel Cron (or an authorized caller). Fails
  // closed: with no CRON_SECRET configured the route answers 503.
  const cron = verifyCron(req)
  if (!cron.ok) {
    return NextResponse.json({ error: cron.error }, { status: cron.status })
  }

  const now = new Date()
  const results = { sent24h: 0, sent1h: 0, skipped: 0, errors: 0 }

  try {
    // ── 24-hour reminders ──
    // Appointments between 23 and 25 hours away, not yet reminded
    const in23h = new Date(now.getTime() + 23 * 3600_000).toISOString()
    const in25h = new Date(now.getTime() + 25 * 3600_000).toISOString()

    const { data: appts24 } = await db()
      .from('agent_appointments')
      .select('*')
      .in('status', ['requested', 'confirmed'])
      .eq('reminder_24h_sent', false)
      .gte('appointment_at', in23h)
      .lte('appointment_at', in25h)

    for (const apt of appts24 ?? []) {
      const outcome = await sendReminder(apt, '24h')
      if (outcome === 'skipped') {
        results.skipped++
      } else if (outcome === 'sent') {
        await db()
          .from('agent_appointments')
          .update({ reminder_24h_sent: true })
          .eq('id', apt.id)
        results.sent24h++
      } else {
        results.errors++
      }
    }

    // ── 1-hour reminders ──
    const in30m = new Date(now.getTime() + 30 * 60_000).toISOString()
    const in90m = new Date(now.getTime() + 90 * 60_000).toISOString()

    const { data: appts1 } = await db()
      .from('agent_appointments')
      .select('*')
      .in('status', ['requested', 'confirmed'])
      .eq('reminder_1h_sent', false)
      .gte('appointment_at', in30m)
      .lte('appointment_at', in90m)

    for (const apt of appts1 ?? []) {
      const outcome = await sendReminder(apt, '1h')
      if (outcome === 'skipped') {
        results.skipped++
      } else if (outcome === 'sent') {
        await db()
          .from('agent_appointments')
          .update({ reminder_1h_sent: true })
          .eq('id', apt.id)
        results.sent1h++
      } else {
        results.errors++
      }
    }

    return NextResponse.json({ ok: true, ...results })
  } catch (err) {
    console.error('[cron/reminders] error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal error' },
      { status: 500 },
    )
  }
}

type ReminderOutcome = 'sent' | 'skipped' | 'error'

function templateNameFor(kind: '24h' | '1h'): string | null {
  const v =
    kind === '24h'
      ? process.env.APPOINTMENT_REMINDER_TEMPLATE_24H
      : process.env.APPOINTMENT_REMINDER_TEMPLATE_1H
  return v && v.trim() ? v.trim() : null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function sendReminder(apt: any, kind: '24h' | '1h'): Promise<ReminderOutcome> {
  try {
    // Only send to real phone numbers (not website web_ placeholders)
    if (!apt.customer_phone || apt.customer_phone.startsWith('web_')) {
      return 'skipped'
    }

    // Free text is never used for reminders: a template is mandatory.
    const templateName = templateNameFor(kind)
    if (!templateName) {
      console.warn(
        `[cron/reminders] skipped ${kind} reminder ${apt.id}: no template configured ` +
          `(set APPOINTMENT_REMINDER_TEMPLATE_${kind.toUpperCase()})`,
      )
      return 'skipped'
    }

    // Get the tenant's WhatsApp credentials
    const { data: waConfig } = await db()
      .from('whatsapp_config')
      .select('id, phone_number_id, access_token, status')
      .eq('user_id', apt.tenant_id)
      .maybeSingle()

    if (
      !waConfig?.phone_number_id ||
      !waConfig?.access_token ||
      waConfig.status === 'disconnected'
    ) {
      return 'skipped'
    }

    // The tenant must have this template APPROVED in their own account.
    const { data: tpl } = await db()
      .from('message_templates')
      .select('name, language, category, status')
      .eq('user_id', apt.tenant_id)
      .eq('name', templateName)
      .eq('status', 'Approved')
      .limit(1)
      .maybeSingle()
    if (!tpl) {
      console.warn(
        `[cron/reminders] skipped ${kind} reminder ${apt.id}: template "${templateName}" ` +
          `is not APPROVED for tenant ${apt.tenant_id}`,
      )
      return 'skipped'
    }

    // Shared policy guard (A-13): never message someone who opted out.
    const consent = await loadContactConsent(db(), apt.tenant_id, { phone: apt.customer_phone })
    const verdict = canMessage(consent, { category: tpl.category })
    if (!verdict.allowed) {
      console.warn(`[cron/reminders] skipped ${kind} reminder ${apt.id}: ${verdict.code}`)
      return 'skipped'
    }

    // Wallet pre-flight, same as the other template paths.
    const unitPrice = priceForCategory(tpl.category)
    let orgId: string | null = null
    if (unitPrice > 0) {
      orgId = await getOrgIdForUser(db(), apt.tenant_id)
      if (!orgId || (await getSpendableBalance(db(), orgId)) < unitPrice) {
        console.warn(`[cron/reminders] skipped ${kind} reminder ${apt.id}: insufficient wallet balance`)
        return 'skipped'
      }
    }

    const accessToken = decrypt(waConfig.access_token)
    const when = new Date(apt.appointment_at)
    const timeStr = when.toLocaleString('en-IN', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    })

    let messageId: string
    try {
      const r = await sendTemplateMessage({
        phoneNumberId: waConfig.phone_number_id,
        accessToken,
        to: apt.customer_phone,
        templateName,
        language: tpl.language || 'en_US',
        params: [String(apt.customer_name ?? 'there'), String(apt.service ?? 'your'), timeStr],
      })
      messageId = r.messageId
    } catch (err) {
      const mapped = mapMetaError(err)
      if (mapped.needsReconnect) {
        await markDisconnectedOnAuthError(db(), { configId: waConfig.id }, err)
      }
      console.error(`[cron/reminders] template send failed (${mapped.code ?? 'n/a'}):`, mapped.userMessage)
      return 'error'
    }

    if (unitPrice > 0 && orgId) {
      await deductCredits(db(), {
        orgId,
        userId: apt.tenant_id,
        amount: unitPrice,
        description: `WhatsApp ${tpl.category} appointment reminder`,
        reference: messageId,
      })
    }

    return 'sent'
  } catch (err) {
    console.error('[cron/reminders] send failed:', err instanceof Error ? err.message : 'unknown')
    return 'error'
  }
}
