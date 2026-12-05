import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { sendTextMessage, sendTemplateMessage, sendMediaMessage } from '@/lib/whatsapp/meta-api'
import { canMessage } from '@/lib/optin/can-message'
import { isConversationInWindow } from '@/lib/whatsapp/window'
import { mapMetaError, markDisconnectedOnAuthError } from '@/lib/whatsapp/meta-errors'
import { decrypt, encrypt, isLegacyFormat } from '@/lib/whatsapp/encryption'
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

/**
 * Retrying other number formats (and rewriting contacts.phone) is only valid
 * with Meta sandbox test numbers. Off in production unless explicitly enabled
 * with ALLOW_PHONE_VARIANTS=true (A-19).
 */
const ALLOW_PHONE_VARIANTS =
  process.env.NODE_ENV !== 'production' || process.env.ALLOW_PHONE_VARIANTS === 'true'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Per-user rate limit. Bucket key is scoped to this route so
    // `/broadcast` has an independent budget.
    const limit = checkRateLimit(`send:${user.id}`, RATE_LIMITS.send)
    if (!limit.success) {
      return rateLimitResponse(limit)
    }

    const body = await request.json()
    const {
      conversation_id,
      message_type,
      content_text,
      media_url,
      template_name,
      template_params,
      reply_to_message_id,
    } = body

    if (!conversation_id || !message_type) {
      return NextResponse.json(
        { error: 'conversation_id and message_type are required' },
        { status: 400 }
      )
    }

    // An unknown type used to fall through to the plain-text branch and send
    // whatever was in content_text. Refuse anything outside this list.
    const MEDIA_TYPES = ['image', 'video', 'audio', 'document']
    if (!['text', 'template', ...MEDIA_TYPES].includes(message_type)) {
      return NextResponse.json(
        { error: `Unsupported message_type "${message_type}"` },
        { status: 400 }
      )
    }

    if (message_type === 'text' && !content_text) {
      return NextResponse.json(
        { error: 'content_text is required for text messages' },
        { status: 400 }
      )
    }

    if (MEDIA_TYPES.includes(message_type)) {
      // Meta downloads the file from this link, so it must be a public https
      // address. (Our upload route returns a public storage URL.)
      if (typeof media_url !== 'string' || !/^https:\/\//i.test(media_url)) {
        return NextResponse.json(
          { error: 'media_url (a public https link) is required for media messages' },
          { status: 400 }
        )
      }
    }

    if (message_type === 'template' && !template_name) {
      return NextResponse.json(
        { error: 'template_name is required for template messages' },
        { status: 400 }
      )
    }

    // Fetch conversation and contact
    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('*, contact:contacts(*)')
      .eq('id', conversation_id)
      .eq('user_id', user.id)
      .single()

    if (convError || !conversation) {
      return NextResponse.json(
        { error: 'Conversation not found' },
        { status: 404 }
      )
    }

    const contact = conversation.contact
    if (!contact?.phone) {
      return NextResponse.json(
        { error: 'Contact phone number not found' },
        { status: 400 }
      )
    }

    // Sanitize and validate phone
    const sanitizedPhone = sanitizePhoneForMeta(contact.phone)
    if (!isValidE164(sanitizedPhone)) {
      return NextResponse.json(
        { error: 'Invalid phone number format' },
        { status: 400 }
      )
    }

    // Fetch and decrypt WhatsApp config
    const { data: config, error: configError } = await supabase
      .from('whatsapp_config')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (configError || !config) {
      return NextResponse.json(
        { error: 'WhatsApp not configured. Please set up your WhatsApp integration first.' },
        { status: 400 }
      )
    }

    if (config.status === 'disconnected' || !config.access_token) {
      return NextResponse.json(
        {
          error: 'WhatsApp is disconnected. Please reconnect WhatsApp in Settings.',
          code: 'WHATSAPP_DISCONNECTED',
        },
        { status: 409 }
      )
    }

    // ── Policy guard (A-12 / A-13): 24 h window + consent ──────────
    //   free-form (text/media): only inside the 24 h customer-service window
    //   template: marketing needs recorded opt-in; utility blocked if opted out
    if (message_type !== 'template') {
      const inWindow = await isConversationInWindow(supabase, conversation_id)
      const verdict = canMessage(contact, { category: 'service', inWindow })
      if (!verdict.allowed) {
        return NextResponse.json(
          { error: verdict.reason, code: verdict.code },
          { status: 409 }
        )
      }
    }

    const accessToken = decrypt(config.access_token)

    // Self-heal legacy CBC-encrypted tokens. Fire-and-forget: we
    // return from the send without waiting, so a failed upgrade just
    // means the next send tries again. The upgrade is idempotent —
    // concurrent sends both produce valid GCM ciphertexts of the same
    // plaintext, last write wins.
    if (isLegacyFormat(config.access_token)) {
      void supabase
        .from('whatsapp_config')
        .update({ access_token: encrypt(accessToken) })
        .eq('id', config.id)
        .then(({ error }) => {
          if (error) {
            console.warn(
              '[whatsapp/send] access_token GCM upgrade failed:',
              error.message,
            )
          }
        })
    }

    // ── Wallet pre-flight (template sends only) ────────────────────
    // Free-form text replies inside the 24h window are service
    // messages → free, so we don't bill them here. Template messages
    // (marketing / utility / auth) cost credits; block if the wallet
    // can't cover one. Actual debit happens after the send succeeds.
    let billOrgId: string | null = null
    let billCategory = 'service'
    let billUnitPrice = 0
    if (message_type === 'template') {
      billOrgId = await getOrgIdForUser(supabase, user.id)
      billCategory = await getTemplateCategory(
        supabase,
        user.id,
        template_name,
        body.template_language || undefined,
      )
      billUnitPrice = priceForCategory(billCategory)
      const consent = canMessage(contact, { category: billCategory })
      if (!consent.allowed) {
        return NextResponse.json(
          { error: consent.reason, code: consent.code },
          { status: 403 }
        )
      }
      if (billUnitPrice > 0) {
        if (!billOrgId) {
          return NextResponse.json(
            { error: 'No organization linked to this account — cannot bill messages.' },
            { status: 400 }
          )
        }
        const balance = await getSpendableBalance(supabase, billOrgId)
        if (balance < billUnitPrice) {
          return NextResponse.json(
            {
              error: 'INSUFFICIENT_CREDITS',
              message: `Wallet balance ₹${balance.toFixed(2)} is too low. Top up to send.`,
              balance,
              unit_price: billUnitPrice,
            },
            { status: 402 }
          )
        }
      }
    }

    // Resolve the reply target (if any) to its Meta message_id, which is
    // what `context.message_id` on the outgoing Meta payload needs. The
    // parent must belong to this same conversation — otherwise a caller
    // could quote messages they can't see by guessing UUIDs.
    let contextMessageId: string | undefined
    if (reply_to_message_id) {
      const { data: parent, error: parentError } = await supabase
        .from('messages')
        .select('message_id, conversation_id')
        .eq('id', reply_to_message_id)
        .eq('conversation_id', conversation_id)
        .maybeSingle()

      if (parentError || !parent) {
        return NextResponse.json(
          { error: 'reply_to_message_id not found in this conversation' },
          { status: 400 }
        )
      }
      if (!parent.message_id) {
        // Parent never reached Meta (still in 'sending' or 'failed') — we
        // can't quote it on WhatsApp. Send without context rather than
        // dropping the message entirely.
        console.warn(
          '[whatsapp/send] reply target has no Meta message_id; sending without context'
        )
      } else {
        contextMessageId = parent.message_id
      }
    }

    // Send via Meta API — retry with phone-number variants if Meta rejects
    // with "recipient not in allowed list" (common in sandbox / when a
    // number was registered with/without a trunk 0). If an alternate
    // format succeeds, we persist it back to the contact row so the
    // next send goes through on the first attempt.
    let waMessageId = ''
    let workingPhone = sanitizedPhone

    const attempt = async (phone: string): Promise<string> => {
      if (message_type === 'template') {
        const result = await sendTemplateMessage({
          phoneNumberId: config.phone_number_id,
          accessToken,
          to: phone,
          templateName: template_name,
          // Meta matches a template by name AND language. Without this the
          // send always used the default, so a template approved only in
          // another language (hi, en_GB, ...) failed with "does not exist".
          language: body.template_language || 'en_US',
          params: template_params || [],
          contextMessageId,
        })
        return result.messageId
      }
      if (MEDIA_TYPES.includes(message_type)) {
        const result = await sendMediaMessage({
          phoneNumberId: config.phone_number_id,
          accessToken,
          to: phone,
          mediaType: message_type,
          link: media_url,
          // The inbox sends the file name in content_text. WhatsApp shows it
          // as the document's name; for images and video it would show up as
          // an odd caption, so only documents use it.
          filename: message_type === 'document' ? content_text : undefined,
          contextMessageId,
        })
        return result.messageId
      }
      const result = await sendTextMessage({
        phoneNumberId: config.phone_number_id,
        accessToken,
        to: phone,
        text: content_text,
        contextMessageId,
      })
      return result.messageId
    }

    try {
      // A-19: other number formats are a sandbox workaround; never in production.
      const variants = ALLOW_PHONE_VARIANTS ? phoneVariants(sanitizedPhone) : [sanitizedPhone]
      let lastError: unknown = null

      for (const variant of variants) {
        try {
          waMessageId = await attempt(variant)
          workingPhone = variant
          lastError = null
          break
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          // Only retry when the failure is specifically that the
          // recipient isn't in Meta's allowed list. Any other error
          // (bad token, invalid template, etc.) bubbles up immediately.
          if (!isRecipientNotAllowedError(message)) {
            throw err
          }
          lastError = err
          console.warn(`[whatsapp/send] variant "${variant}" rejected by Meta, trying next…`)
        }
      }

      if (lastError) throw lastError
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown Meta API error'
      console.error('Meta API send failed:', message)
      const mapped = mapMetaError(err)
      // A-25: Graph error 190 => token dead; flag the tenant as disconnected.
      if (mapped.needsReconnect) {
        await markDisconnectedOnAuthError(supabase, { configId: config.id }, err)
      }
      if (mapped.appCode !== 'META_ERROR') {
        return NextResponse.json(
          { error: mapped.userMessage, code: mapped.appCode, meta_code: mapped.code },
          { status: mapped.httpStatus }
        )
      }
      return NextResponse.json(
        { error: `Meta API error: ${message}` },
        { status: 502 }
      )
    }

    // If a non-original variant succeeded, update the contact so future
    // sends go straight through. sanitizePhoneForMeta on workingPhone
    // will yield workingPhone itself, so re-storing preserves it.
    if (ALLOW_PHONE_VARIANTS && workingPhone !== sanitizedPhone) {
      console.log(
        `[whatsapp/send] Auto-corrected contact phone: ${sanitizedPhone} → ${workingPhone}`
      )
      await supabase
        .from('contacts')
        .update({ phone: workingPhone })
        .eq('id', contact.id)
    }

    // Insert message into DB — field names MUST match the messages schema
    // (see supabase/migrations/001_initial_schema.sql):
    //   conversation_id, sender_type, content_type, content_text,
    //   media_url, template_name, message_id, status, created_at
    const { data: messageRecord, error: msgError } = await supabase
      .from('messages')
      .insert({
        conversation_id,
        sender_type: 'agent',
        content_type: message_type,
        content_text: content_text || null,
        media_url: media_url || null,
        template_name: template_name || null,
        message_id: waMessageId,
        status: 'sent',
        reply_to_message_id: reply_to_message_id || null,
      })
      .select()
      .single()

    if (msgError) {
      console.error('Error inserting sent message:', msgError)
      return NextResponse.json(
        { error: `Message sent to Meta but failed to save to DB: ${msgError.message}` },
        { status: 500 }
      )
    }

    // Update conversation
    await supabase
      .from('conversations')
      .update({
        last_message_text: content_text || `[${message_type}]`,
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversation_id)

    // Bill the wallet for template sends (after Meta accepted + DB
    // saved). Service/text messages were priced at 0 above, so this is
    // a no-op for them.
    let charged = 0
    let newBalance: number | undefined
    if (message_type === 'template' && billUnitPrice > 0 && billOrgId) {
      const deb = await deductCredits(supabase, {
        orgId: billOrgId,
        userId: user.id,
        amount: billUnitPrice,
        description: `WhatsApp ${billCategory} message`,
        reference: waMessageId,
      })
      if (deb.ok) {
        charged = billUnitPrice
        newBalance = deb.newBalance
      } else {
        // Message already delivered; log the billing miss but don't
        // fail the request — we honor the sent message.
        console.warn('[whatsapp/send] post-send debit failed:', deb.message)
      }
    }

    return NextResponse.json({
      success: true,
      message_id: messageRecord.id,
      whatsapp_message_id: waMessageId,
      billing: {
        category: billCategory,
        charged: Number(charged.toFixed(4)),
        new_balance: newBalance,
      },
    })
  } catch (error) {
    console.error('Error in WhatsApp send POST:', error)
    return NextResponse.json(
      { error: 'Failed to send message' },
      { status: 500 }
    )
  }
}
