import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
export const dynamic = 'force-dynamic'

/**
 * The dashboard calls this with one recipient per request, so a normal
 * send finishes in well under a second. The budget is here for the
 * other caller: anything hitting the API directly with a large
 * `recipients` array, which would otherwise be cut off at the platform
 * default mid-loop, having already charged for the messages it sent.
 */
export const maxDuration = 60
import { sendTemplateMessage } from '@/lib/whatsapp/meta-api'
import { decrypt } from '@/lib/whatsapp/encryption'
import {
  sanitizePhoneForMeta,
  isValidE164,
  phoneVariants,
  isRecipientNotAllowedError,
} from '@/lib/whatsapp/phone-utils'
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit'
import {
  getOrgIdForUser,
  getTemplateCategory,
  getSpendableBalance,
  priceForCategory,
  deductCredits,
} from '@/lib/billing/credits'
import { filterBroadcastPhones } from '@/lib/optin/manager'
import { mapMetaError, markDisconnectedOnAuthError } from '@/lib/whatsapp/meta-errors'
import { verifyCron } from '@/lib/cron/auth'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { parseHeaderMedia } from '@/lib/broadcasts/header-media'

/**
 * Retrying other number formats re-addresses a message to a number the user
 * did not give us. Only valid with Meta's sandbox test numbers, so it is
 * off in production unless ALLOW_PHONE_VARIANTS=true is set explicitly.
 */
const ALLOW_PHONE_VARIANTS =
  process.env.NODE_ENV !== 'production' || process.env.ALLOW_PHONE_VARIANTS === 'true'

interface BroadcastResult {
  phone: string
  status: 'sent' | 'failed' | 'skipped'
  whatsapp_message_id?: string
  error?: string
}

interface NewRecipient {
  phone: string
  params?: string[]
  /**
   * Which broadcast_recipients row this send belongs to.
   *
   * Sent by the dashboard so a successful send can be written back
   * against the right row. Optional, because the same endpoint is used
   * for one-off sends that belong to no campaign.
   */
  contact_id?: string
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const {
      recipients: newRecipients,
      phone_numbers,
      template_name,
      template_language,
      template_params,
      // The dashboard has always sent this; nothing ever read it, which
      // is why no send was recorded against its campaign.
      broadcast_id,
      internal_user_id,
      header_media,
    } = body
    // Image / video header for templates that have one. Meta rejects every
    // send of such a template when this is missing.
    const headerMedia = parseHeaderMedia(header_media) ?? undefined

    // ── Who is asking ────────────────────────────────────────────────
    //
    // Two callers, one send path. The dashboard arrives with a session.
    // The sweep in /api/cron/broadcast-sweep arrives with the cron
    // secret and names the tenant it is sending for.
    //
    // The alternative was to let the sweep do its own sending, and that
    // means a second copy of the opt-out guard, the credit deduction,
    // Meta's phone-number variants and the recipient write-back. Two
    // billing paths drift, and the one that drifts is the one nobody
    // watches. So the sweep borrows this one instead.
    //
    // The internal branch is deliberately narrow: it needs the shared
    // secret AND an explicit user id, and it grants exactly what a
    // session for that user would have granted. A request with the
    // secret but no id gets nothing.
    const cron = verifyCron(request)
    const isInternal = cron.ok && typeof internal_user_id === 'string' && !!internal_user_id

    let userId: string
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let supabase: any

    if (isInternal) {
      userId = internal_user_id
      // Service-role client: there is no session to carry, so RLS would
      // otherwise hide the tenant's own rows from a job acting for them.
      supabase = supabaseAdmin()
    } else {
      supabase = await createClient()
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()
      if (authError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
      userId = user.id
    }

    // Same budget either way. A sweep that could outrun the dashboard's
    // limit would be a way around it.
    const limit = checkRateLimit(`broadcast:${userId}`, RATE_LIMITS.broadcast)
    if (!limit.success) {
      return rateLimitResponse(limit)
    }

    // Everything below was written against `user.id`. Kept as a local
    // rather than renamed through 300 lines, so this change stays
    // reviewable.
    const user = { id: userId }
    let recipients: NewRecipient[]
    if (Array.isArray(newRecipients) && newRecipients.length > 0) {
      recipients = newRecipients
    } else if (Array.isArray(phone_numbers) && phone_numbers.length > 0) {
      const shared: string[] = Array.isArray(template_params)
        ? template_params
        : []
      recipients = phone_numbers.map((phone: string) => ({
        phone,
        params: shared,
      }))
    } else {
      return NextResponse.json(
        {
          error:
            'Provide either `recipients` (preferred) or `phone_numbers` — must be a non-empty array',
        },
        { status: 400 }
      )
    }
    if (!template_name) {
      return NextResponse.json(
        { error: 'template_name is required' },
        { status: 400 }
      )
    }

    // ── CONSENT GUARD (compliance safety net, A-04 / A-13 / A-14) ──
    // Marketing templates (and any template whose category is unknown)
    // go ONLY to contacts recorded as opted in. Utility / authentication
    // templates go to everyone who has not opted out (STOP). The same
    // rule lives in src/lib/optin/can-message.ts.
    const category = await getTemplateCategory(
      supabase,
      user.id,
      template_name,
      template_language || undefined,
    )
    const consentMode =
      category === 'marketing' ? 'require_opted_in' : 'block_opted_out'
    const optinGuard = await filterBroadcastPhones(
      user.id,
      recipients.map((r) => r.phone),
      consentMode,
    )
    const blockedSet = new Set(optinGuard.blocked.map((b) => b.phone))
    const skippedResults: BroadcastResult[] = optinGuard.blocked.map((b) => ({
      phone: b.phone,
      status: 'skipped',
      error: `Skipped: ${b.reason}`,
    }))
    // Close out the campaign rows of excluded recipients so 'pending' keeps
    // meaning "not tried yet" and the sweep never loops on them.
    if (broadcast_id) {
      for (const r of recipients) {
        if (!r.contact_id || !blockedSet.has(r.phone)) continue
        const reason = optinGuard.blocked.find((b) => b.phone === r.phone)?.reason ?? 'consent'
        const { error: skipErr } = await supabase
          .from('broadcast_recipients')
          .update({ status: 'failed', error_message: `Skipped: ${reason}`.slice(0, 500) })
          .eq('broadcast_id', broadcast_id)
          .eq('contact_id', r.contact_id)
        if (skipErr) console.error('[broadcast] could not mark skipped recipient:', skipErr.message)
      }
    }
    // Keep only recipients that passed the guard.
    recipients = recipients.filter((r) => !blockedSet.has(r.phone))

    if (recipients.length === 0) {
      return NextResponse.json({
        success: true,
        total: skippedResults.length,
        sent: 0,
        failed: 0,
        skipped: skippedResults.length,
        results: skippedResults,
        message:
          category === 'marketing'
            ? 'All recipients were skipped (no recorded opt-in, or opted out). Marketing messages go only to opted-in contacts.'
            : 'All recipients were skipped (opted out or not eligible).',
      })
    }

    const { data: config, error: configError } = await supabase
      .from('whatsapp_config')
      .select('*')
      .eq('user_id', user.id)
      .single()
    if (configError || !config) {
      return NextResponse.json(
        {
          error:
            'WhatsApp not configured. Please set up your WhatsApp integration first.',
        },
        { status: 400 }
      )
    }
    if (config.status === 'disconnected' || !config.access_token) {
      return NextResponse.json(
        { error: 'WhatsApp is disconnected. Please reconnect WhatsApp in Settings.', code: 'WHATSAPP_DISCONNECTED' },
        { status: 409 }
      )
    }
    const accessToken = decrypt(config.access_token)

    const orgId = await getOrgIdForUser(supabase, user.id)
    const unitPrice = priceForCategory(category)
    if (unitPrice > 0) {
      if (!orgId) {
        return NextResponse.json(
          {
            error:
              'No organization linked to this account — cannot bill messages. Contact support.',
          },
          { status: 400 }
        )
      }
      const balance = await getSpendableBalance(supabase, orgId)
      const estimatedTotal = unitPrice * recipients.length
      if (balance < unitPrice) {
        return NextResponse.json(
          {
            error: 'INSUFFICIENT_CREDITS',
            message: `Wallet balance ₹${balance.toFixed(2)} is too low to send. Top up to continue.`,
            balance,
            unit_price: unitPrice,
            estimated_total: estimatedTotal,
          },
          { status: 402 }
        )
      }
    }

    // Start results with the skipped (opted-out) rows so the caller
    // sees a full accounting of every phone they submitted.
    const results: BroadcastResult[] = [...skippedResults]
    let sentCount = 0
    let failedCount = 0
    let totalCharged = 0
    let stoppedForCredits = false
    let stoppedForAuth = false
    for (const recipient of recipients) {
      if (stoppedForAuth) {
        results.push({
          phone: recipient.phone,
          status: 'failed',
          error: 'WhatsApp connection expired - reconnect in Settings',
        })
        failedCount++
        continue
      }
      if (stoppedForCredits) {
        results.push({
          phone: recipient.phone,
          status: 'failed',
          error: 'Insufficient wallet balance',
        })
        failedCount++
        continue
      }
      const sanitized = sanitizePhoneForMeta(recipient.phone)
      if (!isValidE164(sanitized)) {
        results.push({
          phone: recipient.phone,
          status: 'failed',
          error: 'Invalid phone number format',
        })
        failedCount++
        continue
      }
      // A-19: alternative number formats are a sandbox/test-number workaround
      // only. In production we send to exactly the number the user supplied.
      const variants = ALLOW_PHONE_VARIANTS ? phoneVariants(sanitized) : [sanitized]
      let sentMessageId: string | null = null
      let lastError: string | null = null
      for (const variant of variants) {
        try {
          const result = await sendTemplateMessage({
            phoneNumberId: config.phone_number_id,
            accessToken,
            to: variant,
            templateName: template_name,
            language: template_language || 'en_US',
            params: recipient.params ?? [],
            headerMedia,
          })
          sentMessageId = result.messageId
          lastError = null
          break
        } catch (error) {
          const mapped = mapMetaError(error)
          const errorMessage =
            mapped.appCode !== 'META_ERROR'
              ? `${mapped.userMessage} (code ${mapped.code})`
              : error instanceof Error ? error.message : 'Unknown error'
          if (mapped.needsReconnect) {
            await markDisconnectedOnAuthError(supabase, { configId: config.id }, error)
            stoppedForAuth = true
          }
          if (!isRecipientNotAllowedError(errorMessage)) {
            lastError = errorMessage
            break
          }
          lastError = errorMessage
        }
      }
      if (sentMessageId) {
        if (unitPrice > 0 && orgId) {
          const deb = await deductCredits(supabase, {
            orgId,
            userId: user.id,
            amount: unitPrice,
            description: `WhatsApp ${category} message to ${recipient.phone}`,
            reference: sentMessageId,
          })
          if (deb.ok) {
            totalCharged += unitPrice
          } else if (deb.reason === 'insufficient') {
            stoppedForCredits = true
          }
        }
        // ── Record the send against the campaign ──
        //
        // Without this, delivery tracking never worked. The webhook
        // finds a recipient row by whatsapp_message_id, but nothing on
        // the sending side ever wrote that column — the dashboard sent
        // broadcast_id and this route ignored it. So every row stayed
        // 'pending' with a null message id, no ticks ever turned blue,
        // and "resend to unread" had no idea who had read anything.
        //
        // Failures here are logged, never fatal: the message has
        // already gone to the customer and reporting it as failed
        // because the bookkeeping slipped would be worse than a gap in
        // the stats.
        if (broadcast_id && recipient.contact_id) {
          const { error: recErr } = await supabase
            .from('broadcast_recipients')
            .update({
              status: 'sent',
              whatsapp_message_id: sentMessageId,
              sent_at: new Date().toISOString(),
            })
            .eq('broadcast_id', broadcast_id)
            .eq('contact_id', recipient.contact_id)
          if (recErr) {
            console.error('[broadcast] could not mark recipient sent:', recErr.message)
          }
        }

        results.push({
          phone: recipient.phone,
          status: 'sent',
          whatsapp_message_id: sentMessageId,
        })
        sentCount++
      } else {
        console.error(
          `Failed to send broadcast to ${recipient.phone}:`,
          lastError
        )

        // Record the failure too. If only successes are written, a row
        // left at 'pending' is ambiguous — never attempted, or attempted
        // and failed? Marking failures makes 'pending' mean exactly one
        // thing: this recipient has not been tried yet. That is what
        // lets a campaign be resumed safely.
        if (broadcast_id && recipient.contact_id) {
          const { error: recErr } = await supabase
            .from('broadcast_recipients')
            .update({
              status: 'failed',
              error_message: (lastError || 'Unknown error').slice(0, 500),
            })
            .eq('broadcast_id', broadcast_id)
            .eq('contact_id', recipient.contact_id)
          if (recErr) {
            console.error('[broadcast] could not mark recipient failed:', recErr.message)
          }
        }

        results.push({
          phone: recipient.phone,
          status: 'failed',
          error: lastError || 'Unknown error',
        })
        failedCount++
      }
    }
    return NextResponse.json({
      success: true,
      total: recipients.length + skippedResults.length,
      sent: sentCount,
      failed: failedCount,
      skipped: skippedResults.length,
      results,
      billing: {
        category,
        unit_price: unitPrice,
        total_charged: Number(totalCharged.toFixed(4)),
        stopped_for_credits: stoppedForCredits,
      },
    })
  } catch (error) {
    console.error('Error in WhatsApp broadcast POST:', error)
    return NextResponse.json(
      { error: 'Failed to process broadcast' },
      { status: 500 }
    )
  }
}
