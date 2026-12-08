import { NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { decrypt, encrypt, isLegacyFormat } from '@/lib/whatsapp/encryption'
import { getMediaUrl, verifyPhoneNumber } from '@/lib/whatsapp/meta-api'
import { mapTemplateStatus } from '@/lib/whatsapp/template-status'
import { normalizePhone, phonesMatch } from '@/lib/whatsapp/phone-utils'
import { verifyMetaWebhookSignature } from '@/lib/whatsapp/webhook-signature'
import { platformTokenMatches, findTenantByVerifyToken } from '@/lib/whatsapp/verify-token'
import { runAutomationsForTrigger } from '@/lib/automations/engine'
import { runJourneysForInbound } from '@/lib/journeys/runner'
import { handleAdLead, type MetaReferral } from '@/lib/ads-agent/handler'
import { ingestLead } from '@/lib/leads/ingest'
import { linkWebsiteWhatsAppLead } from '@/lib/leads/website-whatsapp'
import { handleWhatsAppMessage } from '@/lib/whatsapp-agent/handler'
import { handleAiAgentMessage } from '@/lib/ai-agent/engine'
import { handleInboundConsent } from '@/lib/optin/manager'
import { routeMessage, type RoutingDecision } from '@/lib/agent-router/router'
// Lazy-initialized to avoid build-time crash when env vars are missing
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _adminClient: any = null
function supabaseAdmin() {
  if (!_adminClient) {
    _adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
  }
  return _adminClient
}
interface WhatsAppMessage {
  id: string
  from: string
  timestamp: string
  type: string
  text?: { body: string }
  image?: { id: string; mime_type: string; caption?: string }
  video?: { id: string; mime_type: string; caption?: string }
  document?: { id: string; mime_type: string; filename?: string; caption?: string }
  audio?: { id: string; mime_type: string }
  sticker?: { id: string; mime_type: string }
  location?: { latitude: number; longitude: number; name?: string; address?: string }
  reaction?: { message_id: string; emoji: string }
  /** Present when the customer swipe-replies to one of our messages. */
  context?: { id: string }
  /** Present when the customer arrived via a Click-to-WhatsApp ad. */
  referral?: {
    source_url?: string
    source_id?: string
    source_type?: string
    headline?: string
    body?: string
    ctwa_clid?: string
  }
}
interface WhatsAppWebhookEntry {
  id: string
  changes: Array<{
    value: {
      messaging_product?: string
      metadata?: {
        display_phone_number: string
        phone_number_id: string
      }
      contacts?: Array<{
        profile?: { name?: string }
        wa_id: string
      }>
      messages?: WhatsAppMessage[]
      statuses?: Array<{
        id: string
        status: string
        timestamp: string
        recipient_id: string
        /** Present on failed statuses: [{ code, title, message, error_data }] */
        errors?: Array<{ code?: number; title?: string; message?: string }>
      }>
      // message_template_status_update events carry these instead of
      // messages/statuses. Meta pushes them when a submitted template is
      // approved, rejected, paused, etc.
      message_template_id?: number | string
      message_template_name?: string
      message_template_language?: string
      event?: string
      reason?: string | null
      // phone_number_quality_update / account_update / template quality+category
      // events (VERIFY exact payloads against Meta's webhook reference).
      display_phone_number?: string
      current_limit?: string
      phone_number?: string
      ban_info?: { waba_ban_state?: string; waba_ban_date?: string }
      previous_category?: string
      new_category?: string
      previous_quality_score?: string
      new_quality_score?: string
    }
    field: string
  }>
}
// GET - Webhook verification
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const mode = searchParams.get('hub.mode')
    const challenge = searchParams.get('hub.challenge')
    const verifyToken = searchParams.get('hub.verify_token')
    if (mode !== 'subscribe' || !challenge || !verifyToken) {
      return NextResponse.json(
        { error: 'Missing verification parameters' },
        { status: 400 }
      )
    }
    // The platform token (what the SaaS owner enters in the Meta app
    // dashboard) must verify even when no client has connected yet.
    if (platformTokenMatches(verifyToken, process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)) {
      return new Response(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    }
    // Otherwise check the verify tokens of clients who connected manually
    const { data: configs, error: configError } = await supabaseAdmin()
      .from('whatsapp_config')
      .select('id, verify_token')
    if (configError || !configs) {
      console.error('Error fetching configs for verification:', configError)
      return NextResponse.json(
        { error: 'Verification failed' },
        { status: 403 }
      )
    }
    const matchedConfig = findTenantByVerifyToken<{ id: string; verify_token: string | null }>(
      verifyToken,
      configs,
      decrypt,
    )
    if (matchedConfig) {
      if (isLegacyFormat(matchedConfig.verify_token)) {
        void supabaseAdmin()
          .from('whatsapp_config')
          .update({ verify_token: encrypt(verifyToken) })
          .eq('id', matchedConfig.id)
          .then(({ error }: { error: unknown }) => {
            if (error) {
              console.warn(
                '[webhook] verify_token GCM upgrade failed:',
                (error as { message?: string })?.message ?? error,
              )
            }
          })
      }
      return new Response(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    }
    return NextResponse.json(
      { error: 'Verification token mismatch' },
      { status: 403 }
    )
  } catch (error) {
    console.error('Error in webhook GET verification:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
export const maxDuration = 60
// POST - Receive messages
export async function POST(request: Request) {
  const rawBody = await request.text()
  const signature = request.headers.get('x-hub-signature-256')
  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    console.warn('[webhook] rejected request with invalid signature')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }
  let body: { entry?: WhatsAppWebhookEntry[] }
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }


  
  // ── Answer Meta first, think afterwards ──
  //
  // This used to `await processWebhook(body)`, which held the webhook
  // open while the AI composed a reply — one to five seconds. Meta
  // retries a webhook it considers slow, and each retry re-ran the whole
  // pipeline: two replies to the customer, two model calls billed to us.
  after(async () => {
    try {
      await processWebhook(body)
    } catch (error) {
      console.error('[webhook] processing failed after response:', error)
    }
  })

  return NextResponse.json({ status: 'received' }, { status: 200 })
}



async function processWebhook(body: { entry?: WhatsAppWebhookEntry[] }) {
  if (!body.entry) return
  // One bad entry/change must never abort the rest of the batch (A-21):
  // every level has its own try/catch + continue.
  for (const entry of body.entry) {
    try {
      for (const change of entry?.changes ?? []) {
        try {
          await processChange(entry, change)
        } catch (err) {
          console.error(
            '[webhook] change failed:',
            change?.field,
            err instanceof Error ? err.message : 'unknown error',
          )
          continue
        }
      }
    } catch (err) {
      console.error('[webhook] entry failed:', err instanceof Error ? err.message : 'unknown error')
      continue
    }
  }
}

async function processChange(
  entry: WhatsAppWebhookEntry,
  change: WhatsAppWebhookEntry['changes'][number],
) {
  const value = change?.value
  if (!value) return
  const wabaId = entry?.id ? String(entry.id) : null

  // ── Account / quality / template-lifecycle fields (A-20) ──
  switch (change.field) {
    case 'message_template_status_update':
      await handleTemplateStatusUpdate(wabaId, value)
      return
    case 'template_category_update':
      await handleTemplateCategoryUpdate(wabaId, value)
      return
    case 'message_template_quality_update':
      await handleTemplateQualityUpdate(wabaId, value)
      return
    case 'phone_number_quality_update':
      await handlePhoneQualityUpdate(wabaId, value)
      return
    case 'account_update':
    case 'account_alerts':
      await handleAccountUpdate(wabaId, value, change.field)
      return
  }
  if (value.message_template_name && value.event) {
    // Older payloads without a recognised field name.
    await handleTemplateStatusUpdate(wabaId, value)
    return
  }

  if (value.statuses) {
    for (const status of value.statuses) {
      try {
        await handleStatusUpdate(status, value.metadata?.phone_number_id ?? null)
      } catch (err) {
        console.error('[webhook] status update failed:', err instanceof Error ? err.message : 'unknown')
        continue
      }
    }
  }
  if (!value.messages || !value.contacts) return
  const phoneNumberId = value.metadata?.phone_number_id
  if (!phoneNumberId) {
    console.warn('[webhook] messages change without metadata.phone_number_id')
    return
  }
  // maybeSingle + UNIQUE(phone_number_id) (migration 011): never throws on duplicates.
  const { data: config, error: configError } = await supabaseAdmin()
    .from('whatsapp_config')
    .select('*')
    .eq('phone_number_id', phoneNumberId)
    .maybeSingle()
  if (configError || !config) {
    console.error('No config found for phone_number_id:', phoneNumberId)
    return
  }
  // Disconnected tenant (owner disconnected, or token revoked): do not process,
  // and do not try to decrypt an empty/NULL token (A-10).
  if (config.status === 'disconnected' || !config.access_token) {
    console.warn('[webhook] skipping disconnected/tokenless config for phone_number_id:', phoneNumberId)
    return
  }
  let decryptedAccessToken: string
  try {
    decryptedAccessToken = decrypt(config.access_token)
  } catch {
    console.error('[webhook] could not decrypt token for phone_number_id:', phoneNumberId)
    return
  }
  for (let i = 0; i < value.messages.length; i++) {
    try {
      const message = value.messages[i]
      // Match the contact entry by wa_id; fall back to index, then a bare
      // object, so a missing profile never throws.
      const contact =
        value.contacts.find((c) => c?.wa_id && c.wa_id === message?.from) ??
        value.contacts[i] ??
        value.contacts[0] ??
        { wa_id: message?.from, profile: undefined }
      await processMessage(
        message,
        contact,
        config.user_id,
        decryptedAccessToken,
        phoneNumberId,
        config.ads_agent_enabled ?? false,
        config.ads_agent_id ?? null,
        config.whatsapp_agent_id ?? null,
        // Inbound messages have no signed-in user to ask, so the
        // business comes from the number the message arrived on.
        // That row is the only thing that knows.
        config.business_id ?? null,
      )
    } catch (err) {
      console.error('[webhook] message failed:', err instanceof Error ? err.message : 'unknown error')
      continue
    }
  }
}

/** All tenants (user ids) connected to this WABA. Empty when unknown. */
async function tenantsForWaba(wabaId: string | null): Promise<string[]> {
  if (!wabaId) return []
  const { data, error } = await supabaseAdmin()
    .from('whatsapp_config')
    .select('user_id')
    .eq('waba_id', wabaId)
  if (error || !data) return []
  return (data as Array<{ user_id: string }>).map((r) => r.user_id)
}

const RECIPIENT_STATUS_LADDER = [
  'pending',
  'sent',
  'delivered',
  'read',
  'replied',
] as const
function ladderLevel(s: string): number {
  const idx = (RECIPIENT_STATUS_LADDER as readonly string[]).indexOf(s)
  return idx < 0 ? -1 : idx
}
function isValidStatusTransition(current: string, incoming: string): boolean {
  if (incoming === 'failed') {
    return current === 'pending' || current === 'sent'
  }
  if (current === 'failed') {
    return false
  }
  const ci = ladderLevel(current)
  const ii = ladderLevel(incoming)
  if (ii < 0) return false
  if (ci < 0) return true
  return ii > ci
}
async function handleTemplateStatusUpdate(
  wabaId: string | null,
  value: {
    message_template_id?: number | string
    message_template_name?: string
    message_template_language?: string
    event?: string
    reason?: string | null
  },
) {
  const metaId =
    value.message_template_id != null
      ? String(value.message_template_id)
      : null
  const name = value.message_template_name
  const language = value.message_template_language
  const event = (value.event || '').toUpperCase()
  if (!metaId && !name) {
    console.warn('[webhook] template status update with no id or name')
    return
  }
  // A-11: resolve the tenant from the WABA id FIRST. There is deliberately no
  // name-only fallback: a template called "welcome" approved for tenant A must
  // never flip tenant B's "welcome".
  const userIds = await tenantsForWaba(wabaId)
  if (userIds.length === 0) {
    console.warn('[webhook] template status update for unknown WABA, ignored:', wabaId)
    return
  }
  // PAUSED / FLAGGED / DISABLED are their own states, not "Rejected" (A-20).
  const patch: Record<string, unknown> = {
    status: mapTemplateStatus(event),
    updated_at: new Date().toISOString(),
  }
  let matchedIds: string[] = []
  if (metaId) {
    const { data, error } = await supabaseAdmin()
      .from('message_templates')
      .update(patch)
      .eq('meta_template_id', metaId)
      .in('user_id', userIds)
      .select('id')
    if (!error && data && data.length > 0) matchedIds = data.map((r: { id: string }) => r.id)
  }
  if (matchedIds.length === 0 && name) {
    let q = supabaseAdmin()
      .from('message_templates')
      .update(patch)
      .eq('name', name)
      .in('user_id', userIds)
    if (language) q = q.eq('language', language)
    const { data, error } = await q.select('id')
    if (error) {
      console.error('[webhook] template status update failed:', error.message)
      return
    }
    matchedIds = (data ?? []).map((r: { id: string }) => r.id)
  }
  // Best-effort: keep Meta's reason (e.g. why it was rejected/paused). Separate
  // update so a database without the column (migration 011) loses nothing else.
  if (matchedIds.length > 0 && value.reason && value.reason !== 'NONE') {
    const { error } = await supabaseAdmin()
      .from('message_templates')
      .update({ status_reason: String(value.reason).slice(0, 500) })
      .in('id', matchedIds)
    if (error) console.warn('[webhook] status_reason not stored:', error.message)
  }
}

/** template_category_update: Meta re-categorised a template (e.g. UTILITY -> MARKETING). Affects billing + consent rules. */
async function handleTemplateCategoryUpdate(
  wabaId: string | null,
  value: {
    message_template_id?: number | string
    message_template_name?: string
    message_template_language?: string
    new_category?: string
  },
) {
  const userIds = await tenantsForWaba(wabaId)
  if (userIds.length === 0 || !value.new_category) return
  const upper = value.new_category.toUpperCase()
  const category =
    upper === 'UTILITY' ? 'Utility' : upper === 'AUTHENTICATION' ? 'Authentication' : 'Marketing'
  let q = supabaseAdmin()
    .from('message_templates')
    .update({ category, updated_at: new Date().toISOString() })
    .in('user_id', userIds)
  if (value.message_template_id != null) q = q.eq('meta_template_id', String(value.message_template_id))
  else if (value.message_template_name) {
    q = q.eq('name', value.message_template_name)
    if (value.message_template_language) q = q.eq('language', value.message_template_language)
  } else return
  const { error } = await q
  if (error) console.error('[webhook] template category update failed:', error.message)
}

/** message_template_quality_update: store the quality score (best effort; needs migration 011). */
async function handleTemplateQualityUpdate(
  wabaId: string | null,
  value: {
    message_template_id?: number | string
    message_template_name?: string
    message_template_language?: string
    new_quality_score?: string
  },
) {
  const userIds = await tenantsForWaba(wabaId)
  if (userIds.length === 0 || !value.new_quality_score) return
  let q = supabaseAdmin()
    .from('message_templates')
    .update({ quality_score: String(value.new_quality_score).toUpperCase(), updated_at: new Date().toISOString() })
    .in('user_id', userIds)
  if (value.message_template_id != null) q = q.eq('meta_template_id', String(value.message_template_id))
  else if (value.message_template_name) {
    q = q.eq('name', value.message_template_name)
    if (value.message_template_language) q = q.eq('language', value.message_template_language)
  } else return
  const { error } = await q
  if (error) console.warn('[webhook] template quality not stored:', error.message)
}

/**
 * phone_number_quality_update: messaging tier / flagged state changed.
 * Stores the tier Meta reports (current_limit) and the raw event, then
 * best-effort refreshes quality_rating from the Graph API (the event itself
 * does not carry the GREEN/YELLOW/RED rating).
 */
async function handlePhoneQualityUpdate(
  wabaId: string | null,
  value: { event?: string; current_limit?: string; display_phone_number?: string },
) {
  if (!wabaId) return
  const { data: configs } = await supabaseAdmin()
    .from('whatsapp_config')
    .select('id, phone_number_id, access_token, status')
    .eq('waba_id', wabaId)
  for (const cfg of (configs ?? []) as Array<{ id: string; phone_number_id: string; access_token: string | null; status: string | null }>) {
    const patch: Record<string, unknown> = {
      quality_event: value.event ?? null,
      quality_updated_at: new Date().toISOString(),
    }
    if (value.current_limit) patch.messaging_limit_tier = value.current_limit
    if (cfg.access_token && cfg.status !== 'disconnected') {
      try {
        const info = await verifyPhoneNumber({
          phoneNumberId: cfg.phone_number_id,
          accessToken: decrypt(cfg.access_token),
        })
        if (info.quality_rating) patch.quality_rating = info.quality_rating
        if (info.messaging_limit_tier) patch.messaging_limit_tier = info.messaging_limit_tier
      } catch {
        // Refresh is optional; keep what the event gave us.
      }
    }
    const { error } = await supabaseAdmin().from('whatsapp_config').update(patch).eq('id', cfg.id)
    if (error) console.warn('[webhook] quality update not stored:', error.message)
  }
}

/**
 * account_update / account_alerts: restrictions, bans, partner removal.
 * VERIFY event names against Meta docs. We record the event and flip the
 * tenant to 'disconnected' only for events that make sending impossible.
 */
async function handleAccountUpdate(
  wabaId: string | null,
  value: { event?: string; ban_info?: { waba_ban_state?: string } },
  field: string,
) {
  if (!wabaId) return
  const event = (value.event || '').toUpperCase()
  const banned = (value.ban_info?.waba_ban_state || '').toUpperCase() === 'DISABLE'
  const patch: Record<string, unknown> = {
    account_status: (event || field).slice(0, 100),
    account_status_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  if (event === 'ACCOUNT_DELETED' || event === 'PARTNER_REMOVED' || (event === 'DISABLED_UPDATE' && banned)) {
    patch.status = 'disconnected'
  }
  const { error } = await supabaseAdmin().from('whatsapp_config').update(patch).eq('waba_id', wabaId)
  if (error) console.warn('[webhook] account update not stored:', error.message)
}
async function handleStatusUpdate(
  status: {
    id: string
    status: string
    timestamp: string
    recipient_id: string
    errors?: Array<{ code?: number; title?: string; message?: string }>
  },
  phoneNumberId: string | null,
) {
  // Tenant guard (A-11): when we know which number this status came from,
  // only touch messages whose conversation belongs to that number's tenant.
  let tenantUserId: string | null = null
  if (phoneNumberId) {
    const { data: cfg } = await supabaseAdmin()
      .from('whatsapp_config')
      .select('user_id')
      .eq('phone_number_id', phoneNumberId)
      .maybeSingle()
    tenantUserId = cfg?.user_id ?? null
  }
  if (tenantUserId) {
    const { data: owner } = await supabaseAdmin()
      .from('messages')
      .select('id, conversations!inner(user_id)')
      .eq('message_id', status.id)
      .limit(1)
    const conv = owner?.[0]?.conversations as { user_id?: string } | { user_id?: string }[] | undefined
    const ownerId = Array.isArray(conv) ? conv[0]?.user_id : conv?.user_id
    if (ownerId && ownerId !== tenantUserId) {
      console.warn('[webhook] status for a message of another tenant ignored')
      return
    }
  }
  const { error: msgErr } = await supabaseAdmin()
    .from('messages')
    .update({ status: status.status })
    .eq('message_id', status.id)
  if (msgErr) {
    console.error('Error updating message status:', msgErr)
  }
  // Persist WHY it failed (A-20): code + title from errors[0]. Separate
  // best-effort update so a DB without these columns (migration 011) still
  // gets the status change above.
  if (status.status === 'failed' && status.errors && status.errors.length > 0) {
    const e0 = status.errors[0]
    const { error: errColErr } = await supabaseAdmin()
      .from('messages')
      .update({
        error_code: e0.code ?? null,
        error_title: (e0.title || e0.message || '').slice(0, 300) || null,
      })
      .eq('message_id', status.id)
    if (errColErr) console.warn('[webhook] failure reason not stored:', errColErr.message)
  }
  const tsIso = new Date(parseInt(status.timestamp) * 1000).toISOString()
  const { data: recipient, error: recFetchErr } = await supabaseAdmin()
    .from('broadcast_recipients')
    .select('id, status')
    .eq('whatsapp_message_id', status.id)
    .maybeSingle()
  if (recFetchErr) {
    console.error('Error fetching broadcast recipient:', recFetchErr)
    return
  }
  if (!recipient) return
  if (!isValidStatusTransition(recipient.status, status.status)) return
  const update: Record<string, unknown> = { status: status.status }
  if (status.status === 'sent' && !('sent_at' in update)) update.sent_at = tsIso
  if (status.status === 'delivered') update.delivered_at = tsIso
  if (status.status === 'read') update.read_at = tsIso
  // Keep Meta's reason on the recipient so the campaign page can show it.
  if (status.status === 'failed' && status.errors && status.errors.length > 0) {
    const e = status.errors[0]
    update.error_message = `${e.title || e.message || 'Delivery failed'} (code ${e.code ?? 'unknown'})`.slice(0, 500)
  }
  const { error: recUpdateErr } = await supabaseAdmin()
    .from('broadcast_recipients')
    .update(update)
    .eq('id', recipient.id)
  if (recUpdateErr) {
    console.error('Error updating broadcast recipient status:', recUpdateErr)
  }
}
/**
 * Marks the contact's latest broadcast as replied (once — only while the
 * recipient is still sent/delivered/read) and returns the broadcast name,
 * so the caller can record the reply as a WhatsApp Marketing lead.
 * Returns null when this message is not a first reply to a broadcast.
 */
async function flagBroadcastReplyIfAny(
  userId: string,
  contactId: string,
): Promise<{ broadcastName: string | null } | null> {
  try {
    const { data: recs, error } = await supabaseAdmin()
      .from('broadcast_recipients')
      .select('id, status, broadcast_id, broadcasts!inner(user_id, name)')
      .eq('contact_id', contactId)
      .eq('broadcasts.user_id', userId)
      .in('status', ['sent', 'delivered', 'read'])
      .order('created_at', { ascending: false })
      .limit(1)
    if (error || !recs || recs.length === 0) return null
    const row = recs[0]
    const { error: updErr } = await supabaseAdmin()
      .from('broadcast_recipients')
      .update({ status: 'replied', replied_at: new Date().toISOString() })
      .eq('id', row.id)
    if (updErr) {
      console.error('Error marking broadcast recipient replied:', updErr)
      return null
    }
    const b = row.broadcasts as { name?: string } | { name?: string }[] | null
    const broadcastName = (Array.isArray(b) ? b[0]?.name : b?.name) ?? null
    return { broadcastName }
  } catch (err) {
    console.error('flagBroadcastReplyIfAny failed:', err)
    return null
  }
}
async function lookupInternalIdByMetaId(
  metaId: string,
  conversationId: string
): Promise<string | null> {
  const { data, error } = await supabaseAdmin()
    .from('messages')
    .select('id')
    .eq('message_id', metaId)
    .eq('conversation_id', conversationId)
    .maybeSingle()
  if (error) {
    console.error('[webhook] lookupInternalIdByMetaId failed:', error.message)
    return null
  }
  return data?.id ?? null
}
async function handleReaction(
  message: WhatsAppMessage,
  conversationId: string,
  contactId: string
) {
  const reaction = message.reaction
  if (!reaction?.message_id) return
  const targetInternalId = await lookupInternalIdByMetaId(
    reaction.message_id,
    conversationId
  )
  if (!targetInternalId) {
    console.warn(
      '[webhook] reaction target message not found; skipping',
      reaction.message_id
    )
    return
  }
  if (!reaction.emoji) {
    const { error: delError } = await supabaseAdmin()
      .from('message_reactions')
      .delete()
      .eq('message_id', targetInternalId)
      .eq('actor_type', 'customer')
      .eq('actor_id', contactId)
    if (delError) {
      console.error('[webhook] reaction delete failed:', delError.message)
    }
    return
  }
  const { error: upsertError } = await supabaseAdmin()
    .from('message_reactions')
    .upsert(
      {
        message_id: targetInternalId,
        conversation_id: conversationId,
        actor_type: 'customer',
        actor_id: contactId,
        emoji: reaction.emoji,
      },
      { onConflict: 'message_id,actor_type,actor_id' }
    )
  if (upsertError) {
    console.error('[webhook] reaction upsert failed:', upsertError.message)
  }
}
async function processMessage(
  message: WhatsAppMessage,
  contact: { profile?: { name?: string }; wa_id?: string },
  userId: string,
  accessToken: string,
  phoneNumberId: string,
  adsAgentEnabled: boolean,
  adsAgentId: string | null,
  whatsappAgentId: string | null,
  businessId: string | null,
) {
  const senderPhone = normalizePhone(message.from)
  // Users without a profile name (and some system messages) carry no profile.
  const contactName = contact?.profile?.name ?? ''
  const contactOutcome = await findOrCreateContact(
    userId,
    senderPhone,
    contactName,
    businessId
  )
  if (!contactOutcome) return
  const contactRecord = contactOutcome.contact
  const conversation = await findOrCreateConversation(
    userId,
    contactRecord.id,
    businessId
  )
  if (!conversation) return
  if (message.type === 'reaction') {
    await handleReaction(message, conversation.id, contactRecord.id)
    return
  }
  const { contentText, mediaUrl, mediaType } = await parseMessageContent(
    message,
    accessToken
  )
  let replyToInternalId: string | null = null
  if (message.context?.id) {
    replyToInternalId = await lookupInternalIdByMetaId(
      message.context.id,
      conversation.id
    )
    if (!replyToInternalId) {
      console.warn(
        '[webhook] reply context parent not found:',
        message.context.id
      )
    }
  }
  void mediaType
  const ALLOWED_CONTENT_TYPES = new Set([
    'text', 'image', 'document', 'audio', 'video', 'location', 'template',
  ])
  const contentType = ALLOWED_CONTENT_TYPES.has(message.type)
    ? message.type
    : message.type === 'sticker'
      ? 'image'
      : 'text'
  const { count: priorCustomerMsgCount } = await supabaseAdmin()
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', conversation.id)
    .eq('sender_type', 'customer')
  const isFirstInboundMessage = (priorCustomerMsgCount ?? 0) === 0
  const { error: msgError } = await supabaseAdmin().from('messages').insert({
    conversation_id: conversation.id,
    sender_type: 'customer',
    content_type: contentType,
    content_text: contentText,
    media_url: mediaUrl,
    message_id: message.id,
    status: 'delivered',
    created_at: new Date(parseInt(message.timestamp) * 1000).toISOString(),
    reply_to_message_id: replyToInternalId,
  })

  
  if (msgError) {
    // 23505 is a unique-constraint violation, and on this table it means
    // one thing: Meta has sent us this message before. Migration 023
    // added the constraint so a retry lands here instead of producing a
    // second reply and a second model call.
    if (msgError.code === '23505') {
      console.log('[webhook] duplicate delivery, already handled:', message.id)
      return
    }
    console.error('Error inserting message:', msgError)
    return
  }

  
  const { error: convError } = await supabaseAdmin()
    .from('conversations')
    .update({
      last_message_text: contentText || `[${message.type}]`,
      last_message_at: new Date().toISOString(),
      unread_count: (conversation.unread_count || 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversation.id)
  if (convError) {
    console.error('Error updating conversation:', convError)
  }
  const broadcastReply = await flagBroadcastReplyIfAny(userId, contactRecord.id)
  const inboundText = contentText ?? message.text?.body ?? ''
  // ── OPT-IN / OPT-OUT (compliance) ──
  // Honor STOP/START immediately. If the message was a consent keyword,
  // record it and stop — don't run agents/journeys on it.
  const consentHandled = await handleInboundConsent({
    userId,
    contactId: contactRecord.id,
    phone: senderPhone,
    inboundText,
  })
  if (consentHandled) return
  // ── JOURNEYS FIRST (deterministic, always) ──
  // Journeys answer first. If one did, skip AI agents entirely.
  // Their non-messaging steps (tag, assign, create deal, update field)
  // still run, because a merchant is relying on those regardless of who
  // spoke.
  let journeyReplied = false
  try {
    journeyReplied = await runJourneysForInbound({
      userId,
      businessId,
      conversationId: conversation.id,
      contactId: contactRecord.id,
      customerPhone: senderPhone,
      inboundText,
      phoneNumberId,
      accessToken,
    })
  } catch (err) {
    console.error('[journeys] dispatch failed:', err)
  }

  // ── AGENT ROUTER ──
  // Replaces the old sequential chain. The router picks exactly ONE
  // agent system for each message: sticky session → ads → broadcast →
  // keyword → LLM intent → fallback. No more double-replies.
  const referral = message.referral ?? null
  const isAdLead = !!(referral && (referral.source_id || referral.source_type === 'ad'))

  let agentReplied = false
  if (!journeyReplied) {
    let routing: RoutingDecision | null = null
    try {
      routing = await routeMessage({
        tenantId: userId,
        conversationId: conversation.id,
        contactPhone: senderPhone,
        inboundText,
        isAdLead,
        adsAgentId,
        adsAgentEnabled,
      })
    } catch (err) {
      console.error('[agent-router] routing failed:', err)
    }

    if (routing) {
      console.log(`[agent-router] → ${routing.system} via ${routing.method}${routing.intentLabel ? ` (intent: ${routing.intentLabel})` : ''} [${routing.latencyMs}ms]`)

      // ── ADS AGENT (special handler, separate flow) ──
      if (routing.method === 'ads' && adsAgentId && isAdLead) {
        try {
          agentReplied = await handleAdLead({
            tenantId: userId,
            agentId: adsAgentId,
            conversationId: conversation.id,
            contactId: contactRecord.id,
            customerPhone: senderPhone,
            contactName,
            inboundText,
            phoneNumberId,
            accessToken,
            referral: referral as MetaReferral,
          })
        } catch (err) {
          console.error('[ads-agent] dispatch failed:', err)
        }
        if (agentReplied) {
          // Skip automations sends — ads agent already replied
          return
        }
      }

      // ── ECOMMERCE AGENT (own tables, own sessions) ──
      if (routing.system === 'ecommerce') {
        try {
          console.log(`[ai-agent] Dispatching: type=${message.type}, inboundText="${inboundText}", from=${senderPhone}`)
          await handleAiAgentMessage({
            userId,
            contactPhone: senderPhone,
            inboundMessage: inboundText,
            supabase: supabaseAdmin(),
          })
          agentReplied = true
        } catch (err) {
          console.error('[ai-ecommerce-agent] dispatch failed:', err)
        }
      }

      // ── GENERAL AGENT (sales, support, realestate, etc.) ──
      // Debug: log the exact dispatch decision so we can see if agentId is null
      console.log('[webhook-dispatch] general check:',
        'system=', routing.system,
        '| agentId=', routing.agentId,
        '| agentReplied=', agentReplied,
        '| willDispatch=', !agentReplied && routing.system.startsWith('general:') && !!routing.agentId,
      )
      if (!agentReplied && routing.system.startsWith('general:') && routing.agentId) {
        try {
          console.log('[webhook-dispatch] calling handleWhatsAppMessage with agentId=', routing.agentId)
          agentReplied = await handleWhatsAppMessage({
            tenantId: userId,
            agentId: routing.agentId,
            conversationId: conversation.id,
            contactId: contactRecord.id,
            customerPhone: senderPhone,
            contactName,
            inboundText,
            phoneNumberId,
            accessToken,
          })
          console.log('[webhook-dispatch] handleWhatsAppMessage returned:', agentReplied)
        } catch (err) {
          console.error('[whatsapp-agent] dispatch failed:', err)
        }
      }
    }
  }

  // ── AD LEAD CAPTURE (works with or without the ads agent) ──
  // A Click-to-WhatsApp lead must land in Leads even when the merchant
  // never switched the ads agent on, or a journey answered first.
  // Previously the lead was only recorded inside handleAdLead(), so
  // "zero setup, ad leads are captured automatically" was only true for
  // merchants who had configured an ads agent. When the ads agent DID
  // reply it already recorded the lead and returned above, so reaching
  // this point with isAdLead means nobody has recorded it yet.
  if (isAdLead && referral) {
    try {
      await ingestLead({
        tenantId: userId,
        businessId,
        contactId: contactRecord.id,
        conversationId: conversation.id,
        source: 'meta_ads',
        name: contactName,
        phone: senderPhone,
        adId: referral.source_id ?? null,
        adHeadline: referral.headline ?? null,
        ctwaClid: referral.ctwa_clid ?? null,
        lastMessage: inboundText,
        extra: referral.source_url ? { source_url: referral.source_url } : undefined,
      })
    } catch (err) {
      console.error('[leads] ad lead capture failed:', err)
    }
  }

  // ── WEBSITE WHATSAPP LEAD ──
  // The chat button on the merchant's website adds "(Ref ABC123)" to the
  // message. Linking it back to the click gives the lead its Google Ads /
  // UTM / site source. A Click-to-WhatsApp ad lead is already recorded above.
  let websiteLead = false
  if (!isAdLead && inboundText) {
    try {
      websiteLead = await linkWebsiteWhatsAppLead({
        tenantId: userId,
        businessId,
        contactId: contactRecord.id,
        conversationId: conversation.id,
        name: contactName,
        phone: senderPhone,
        text: inboundText,
      })
    } catch (err) {
      console.error('[leads] website whatsapp lead failed:', err)
    }
  }

  // ── WHATSAPP MARKETING LEAD ──
  // Someone answering a broadcast is a lead the merchant paid for. Only the
  // FIRST reply counts (flagBroadcastReplyIfAny returns null afterwards), and
  // a Click-to-WhatsApp ad lead is already recorded above, so skip those.
  if (broadcastReply && !isAdLead && !websiteLead) {
    try {
      await ingestLead({
        tenantId: userId,
        businessId,
        contactId: contactRecord.id,
        conversationId: conversation.id,
        source: 'whatsapp',
        name: contactName,
        phone: senderPhone,
        campaign: broadcastReply.broadcastName,
        lastMessage: inboundText,
      })
    } catch (err) {
      console.error('[leads] broadcast reply lead capture failed:', err)
    }
  }

  // ── AUTOMATIONS LAST ──
  const automationTriggers: (
    | 'new_contact_created'
    | 'first_inbound_message'
    | 'new_message_received'
    | 'keyword_match'
  )[] = ['new_message_received', 'keyword_match']
  if (contactOutcome.wasCreated) automationTriggers.unshift('new_contact_created')
  if (isFirstInboundMessage) automationTriggers.unshift('first_inbound_message')
  await Promise.allSettled(
    automationTriggers.map((triggerType) =>
      runAutomationsForTrigger({
        userId,
        businessId,
        triggerType,
        contactId: contactRecord.id,
        suppressReplies: journeyReplied || agentReplied,
        context: {
          message_text: inboundText,
          conversation_id: conversation.id,
        },
      }),
    ),
  )
}
async function parseMessageContent(
  message: WhatsAppMessage,
  accessToken: string
): Promise<{
  contentText: string | null
  mediaUrl: string | null
  mediaType: string | null
}> {
  const verifyAndBuildUrl = async (
    mediaId: string
  ): Promise<string | null> => {
    try {
      await getMediaUrl({ mediaId, accessToken })
      return `/api/whatsapp/media/${mediaId}`
    } catch (error) {
      console.error(
        `Failed to verify media ${mediaId} with Meta:`,
        error instanceof Error ? error.message : error
      )
      return null
    }
  }
  switch (message.type) {
    case 'text':
      return { contentText: message.text?.body || null, mediaUrl: null, mediaType: null }
    case 'image':
      if (message.image?.id) {
        return { contentText: message.image.caption || null, mediaUrl: await verifyAndBuildUrl(message.image.id), mediaType: message.image.mime_type }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'video':
      if (message.video?.id) {
        return { contentText: message.video.caption || null, mediaUrl: await verifyAndBuildUrl(message.video.id), mediaType: message.video.mime_type }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'document':
      if (message.document?.id) {
        return { contentText: message.document.caption || message.document.filename || null, mediaUrl: await verifyAndBuildUrl(message.document.id), mediaType: message.document.mime_type }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'audio':
      if (message.audio?.id) {
        return { contentText: null, mediaUrl: await verifyAndBuildUrl(message.audio.id), mediaType: message.audio.mime_type }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'sticker':
      if (message.sticker?.id) {
        return { contentText: null, mediaUrl: await verifyAndBuildUrl(message.sticker.id), mediaType: message.sticker.mime_type }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'location':
      if (message.location) {
        const loc = message.location
        const locationText = [loc.name, loc.address, `${loc.latitude},${loc.longitude}`].filter(Boolean).join(' - ')
        return { contentText: locationText, mediaUrl: null, mediaType: null }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    case 'reaction':
      return { contentText: message.reaction?.emoji || null, mediaUrl: null, mediaType: null }

    // ── Interactive button/list replies ──
    // When customer clicks a quick-reply button (e.g. "Pay Online", "Cash on Delivery")
    // WhatsApp sends type='interactive' with button_reply or list_reply
    case 'interactive': {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const interactive = (message as any).interactive
      if (interactive?.button_reply) {
        // Button reply: use the button ID as text (e.g. "pay_online", "pay_cod")
        // Also include title as fallback for intent detection
        return { contentText: interactive.button_reply.id || interactive.button_reply.title || null, mediaUrl: null, mediaType: null }
      }
      if (interactive?.list_reply) {
        // List reply: use the list item ID or title
        return { contentText: interactive.list_reply.id || interactive.list_reply.title || null, mediaUrl: null, mediaType: null }
      }
      return { contentText: null, mediaUrl: null, mediaType: null }
    }

    // ── Button template replies ──
    // When customer clicks a template quick-reply button
    case 'button':
      return { contentText: (message as any).button?.text || (message as any).button?.payload || null, mediaUrl: null, mediaType: null }

    default:
      return { contentText: `[Unsupported message type: ${message.type}]`, mediaUrl: null, mediaType: null }
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ContactRow = any
interface ContactOutcome {
  contact: ContactRow
  wasCreated: boolean
}
async function findOrCreateContact(
  userId: string,
  phone: string,
  name: string,
  businessId: string | null
): Promise<ContactOutcome | null> {
  // A-22: query by normalised phone with a limit instead of loading every
  // contact of the tenant on each inbound message. Pass 1 hits the common
  // stored forms exactly; pass 2 narrows by the last 4 digits and applies the
  // trunk-prefix-tolerant phonesMatch in JS on at most 200 rows.
  const digits = normalizePhone(phone)
  let existingContact: ContactRow | undefined
  {
    const { data: exact, error: exactError } = await supabaseAdmin()
      .from('contacts')
      .select('*')
      .eq('user_id', userId)
      .in('phone', [phone, digits, `+${digits}`])
      .limit(5)
    if (exactError) {
      console.error('Error fetching contacts:', exactError)
      return null
    }
    existingContact = (exact ?? []).find((c: ContactRow) => phonesMatch(c.phone, phone))
    if (!existingContact && digits.length >= 8) {
      const { data: near, error: nearError } = await supabaseAdmin()
        .from('contacts')
        .select('*')
        .eq('user_id', userId)
        .like('phone', `%${digits.slice(-4)}`)
        .limit(200)
      if (nearError) {
        console.error('Error fetching contacts:', nearError)
        return null
      }
      existingContact = (near ?? []).find((c: ContactRow) => phonesMatch(c.phone, phone))
    }
  }
  if (existingContact) {
    if (name && name !== existingContact.name) {
      await supabaseAdmin()
        .from('contacts')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', existingContact.id)
    }
    return { contact: existingContact, wasCreated: false }
  }
  const { data: newContact, error: createError } = await supabaseAdmin()
    .from('contacts')
    .insert({ user_id: userId, phone, name: name || phone, business_id: businessId })
    .select()
    .single()
  if (createError) {
    console.error('Error creating contact:', createError)
    return null
  }
  return { contact: newContact, wasCreated: true }
}
async function findOrCreateConversation(
  userId: string,
  contactId: string,
  businessId: string | null
) {
  const { data: existing, error: findError } = await supabaseAdmin()
    .from('conversations')
    .select('*')
    .eq('user_id', userId)
    .eq('contact_id', contactId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (!findError && existing) {
    return existing
  }
  const { data: newConv, error: createError } = await supabaseAdmin()
    .from('conversations')
    .insert({ user_id: userId, contact_id: contactId, business_id: businessId })
    .select()
    .single()
  if (createError) {
    console.error('Error creating conversation:', createError)
    return null
  }
  return newConv
}
