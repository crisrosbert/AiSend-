import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { verifyPhoneNumber } from '@/lib/whatsapp/meta-api'
import { encrypt, decrypt } from '@/lib/whatsapp/encryption'
import { currentBusinessId } from '@/lib/business/server'
import { GRAPH_BASE_URL } from '@/lib/meta/graph-version'
import { mapMetaError, markDisconnectedOnAuthError } from '@/lib/whatsapp/meta-errors'

/**
 * GET /api/whatsapp/config
 *
 * Used by the "Test API Connection" button and by the page to check
 * whether the saved config is healthy. Returns 200 in all non-auth cases
 * so the UI can render an appropriate message rather than show a 500.
 *
 * Response shape:
 *   { connected: true,  phone_info: {...} }
 *   { connected: false, reason: 'no_config',        message: '...' }
 *   { connected: false, reason: 'token_corrupted',  message: '...', needs_reset: true }
 *   { connected: false, reason: 'meta_api_error',   message: '...' }
 *   { connected: false, reason: 'disconnected',     message: '...', needs_connect: true }
 *   { connected: false, reason: 'reconnect_required', message: '...', needs_reconnect: true }  (Graph error 190)
 */
export async function GET() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: config, error: configError } = await supabase
      .from('whatsapp_config')
      .select('id, phone_number_id, access_token, status')
      .eq('user_id', user.id)
      .maybeSingle()

    if (configError) {
      console.error('Error fetching whatsapp_config:', configError)
      return NextResponse.json(
        { connected: false, reason: 'db_error', message: 'Failed to fetch configuration' },
        { status: 200 }
      )
    }

    if (!config) {
      return NextResponse.json(
        {
          connected: false,
          reason: 'no_config',
          message: 'No WhatsApp configuration saved yet. Fill in the form and click Save Configuration.',
        },
        { status: 200 }
      )
    }

    // Disconnected by the owner (or after Graph error 190): no token to test.
    if (config.status === 'disconnected' || !config.access_token) {
      return NextResponse.json(
        {
          connected: false,
          reason: 'disconnected',
          needs_connect: true,
          message: 'WhatsApp is disconnected. Use "Connect WhatsApp" to link your number again.',
        },
        { status: 200 }
      )
    }

    // Try to decrypt the stored token with the current ENCRYPTION_KEY.
    // If this fails, the key changed (or was never consistent across envs).
    let accessToken: string
    try {
      accessToken = decrypt(config.access_token)
    } catch (err) {
      console.error('[whatsapp/config GET] Token decryption failed:', err)
      return NextResponse.json(
        {
          connected: false,
          reason: 'token_corrupted',
          needs_reset: true,
          message:
            'The stored access token cannot be decrypted with the current ENCRYPTION_KEY. This usually means the key changed, or it differs between environments (local vs Hostinger vs Vercel). Click "Reset Configuration" below, then re-save.',
        },
        { status: 200 }
      )
    }

    // Validate credentials against Meta
    try {
      const phoneInfo = await verifyPhoneNumber({
        phoneNumberId: config.phone_number_id,
        accessToken,
      })
      return NextResponse.json({ connected: true, phone_info: phoneInfo })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown Meta API error'
      console.error('[whatsapp/config GET] Meta API verification failed:', message)
      // A-25: Graph error 190 = token expired/revoked. Flip to disconnected and
      // ask the user to reconnect instead of showing a raw Meta error.
      const mapped = mapMetaError(err)
      if (mapped.needsReconnect) {
        await markDisconnectedOnAuthError(supabase, { configId: config.id }, err)
        return NextResponse.json(
          {
            connected: false,
            reason: 'reconnect_required',
            needs_reconnect: true,
            message: mapped.userMessage,
          },
          { status: 200 }
        )
      }
      return NextResponse.json(
        {
          connected: false,
          reason: 'meta_api_error',
          message: `Meta API rejected the credentials: ${message}`,
        },
        { status: 200 }
      )
    }
  } catch (error) {
    console.error('Error in WhatsApp config GET:', error)
    return NextResponse.json(
      { connected: false, reason: 'unknown', message: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /{waba_id}/subscribed_apps. Returns null on success, or a short
 * message for the user when Meta refused or could not be reached.
 */
async function subscribeAppToWaba(wabaId: string, accessToken: string): Promise<string | null> {
  try {
    const res = await fetch(`${GRAPH_BASE_URL}/${encodeURIComponent(wabaId)}/subscribed_apps`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) return null
    const e = await res.json().catch(() => ({}))
    return e?.error?.message || 'Could not subscribe the app to your WhatsApp Business Account.'
  } catch {
    return 'Could not subscribe the app to your WhatsApp Business Account (network).'
  }
}

/**
 * POST /api/whatsapp/config
 *
 * Saves or updates the WhatsApp config for the authenticated user.
 * Verifies credentials with Meta first, then encrypts and stores.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { phone_number_id, waba_id, access_token, verify_token } = body

    if (!access_token || !phone_number_id) {
      return NextResponse.json(
        { error: 'access_token and phone_number_id are required' },
        { status: 400 }
      )
    }

    // Verify credentials with Meta BEFORE saving
    let phoneInfo
    try {
      phoneInfo = await verifyPhoneNumber({
        phoneNumberId: phone_number_id,
        accessToken: access_token,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown Meta API error'
      console.error('Meta API verification failed during save:', message)
      return NextResponse.json(
        { error: `Meta API error: ${message}` },
        { status: 400 }
      )
    }

    // Encrypt sensitive tokens before storing
    let encryptedAccessToken: string
    let encryptedVerifyToken: string | null
    try {
      encryptedAccessToken = encrypt(access_token)
      encryptedVerifyToken = verify_token ? encrypt(verify_token) : null
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown encryption error'
      console.error('Encryption failed:', message)
      return NextResponse.json(
        {
          error:
            'Failed to encrypt token. Check that ENCRYPTION_KEY is a valid 64-character hex string in your environment variables.',
        },
        { status: 500 }
      )
    }

    // Upsert — overwrite any existing (possibly corrupted) config
    const { data: existing } = await supabase
      .from('whatsapp_config')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (existing) {
      const { error: updateError } = await supabase
        .from('whatsapp_config')
        .update({
          phone_number_id,
          waba_id: waba_id || null,
          access_token: encryptedAccessToken,
          verify_token: encryptedVerifyToken,
          status: 'connected',
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id)

      if (updateError) {
        console.error('Error updating whatsapp_config:', updateError)
        if (updateError.code === '23505') {
          return NextResponse.json(
            { error: 'This WhatsApp number is already connected to another account.' },
            { status: 409 }
          )
        }
        return NextResponse.json(
          { error: 'Failed to update configuration' },
          { status: 500 }
        )
      }
    } else {
      const { error: insertError } = await supabase
        .from('whatsapp_config')
        .insert({
          user_id: user.id,
          // The business connecting the number. One WABA number serves
          // one business, so this is set at connect time and not
          // re-derived later.
          business_id: await currentBusinessId(supabase, user.id, request),
          phone_number_id,
          waba_id: waba_id || null,
          access_token: encryptedAccessToken,
          verify_token: encryptedVerifyToken,
          status: 'connected',
          connected_at: new Date().toISOString(),
        })

      if (insertError) {
        console.error('Error inserting whatsapp_config:', insertError)
        if (insertError.code === '23505') {
          return NextResponse.json(
            { error: 'This WhatsApp number is already connected to another account.' },
            { status: 409 }
          )
        }
        return NextResponse.json(
          { error: 'Failed to save configuration' },
          { status: 500 }
        )
      }
    }

    // Subscribe our app to the WABA so replies, opt-outs and delivery
    // statuses reach the webhook. Embedded Signup already does this; a
    // manual save must too, because "Disconnect WhatsApp" unsubscribes the
    // app from the WABA. Best effort: the credentials are saved either way.
    const subscribeWarning = waba_id ? await subscribeAppToWaba(waba_id, access_token) : null

    return NextResponse.json({
      success: true,
      phone_info: phoneInfo,
      ...(subscribeWarning ? { subscribe_warning: subscribeWarning } : {}),
    })
  } catch (error) {
    console.error('Error in WhatsApp config POST:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * DELETE /api/whatsapp/config
 *
 * "Disconnect WhatsApp". Does NOT delete the row or any contacts/messages:
 *   1. best effort: DELETE /{waba_id}/subscribed_apps with the stored token so
 *      Meta stops posting this WABA's webhooks to our app (A-10). Failure here
 *      (expired token, undecryptable token, network) never blocks step 2.
 *   2. status = 'disconnected' and access_token = NULL (the token is gone from
 *      our database; two_step_pin is kept so the same number can be reconnected).
 *
 * Also covers the old "Reset Configuration" recovery for an undecryptable token.
 * Requires access_token to be nullable (migration 011).
 */
export async function DELETE() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('id, waba_id, access_token')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!config) {
      return NextResponse.json({ success: true, unsubscribed: false, already_disconnected: true })
    }

    // 1) Best-effort unsubscribe our app from the customer's WABA.
    let unsubscribed = false
    if (config.waba_id && config.access_token) {
      try {
        const token = decrypt(config.access_token)
        const res = await fetch(`${GRAPH_BASE_URL}/${encodeURIComponent(config.waba_id)}/subscribed_apps`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
        unsubscribed = res.ok
        if (!res.ok) {
          console.warn('[whatsapp/config DELETE] unsubscribe returned HTTP', res.status)
        }
      } catch {
        // Never log the error object: it could carry request details.
        console.warn('[whatsapp/config DELETE] unsubscribe skipped (token unusable or network error)')
      }
    }

    // 2) Mark disconnected and drop the token. Keep contacts/messages/config row.
    const { error: updateError } = await supabase
      .from('whatsapp_config')
      .update({
        status: 'disconnected',
        access_token: null,
        verify_token: null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', user.id)

    if (updateError) {
      console.error('Error disconnecting whatsapp_config:', updateError)
      return NextResponse.json(
        { error: 'Failed to disconnect WhatsApp' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, unsubscribed })
  } catch (error) {
    console.error('Error in WhatsApp config DELETE:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
