'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { isWalletModeClient } from '@/lib/billing/mode'
import { Loader2 } from 'lucide-react'
import { GRAPH_VERSION } from '@/lib/meta/graph-version'
import { Card, CardContent } from '@/components/ui/card'

/**
 * "Connect WhatsApp" — a one-click Embedded Signup launcher.
 *
 * Loads the Facebook JS SDK, opens Meta's hosted signup popup, captures
 * the returned code + waba_id + phone_number_id, and posts them to
 * /api/whatsapp/embedded-signup which exchanges + stores the client's
 * credentials. The client never touches the Meta developer dashboard.
 *
 * Requires:
 *   - NEXT_PUBLIC_META_APP_ID  (your Meta App ID)
 *   - NEXT_PUBLIC_META_CONFIG_ID (Embedded Signup configuration ID from
 *     Meta App Dashboard → WhatsApp → Embedded Signup)
 *
 * Until the Meta app is published + approved as a Tech Provider with
 * Advanced Access, the popup only works for app admins/testers. The code
 * is correct and goes live unchanged once Meta approves.
 */

type FBLoginResponse = { authResponse?: { code?: string; signedRequest?: string } }
type FBSdk = {
  init: (opts: Record<string, unknown>) => void
  login: (
    cb: (response: FBLoginResponse) => void,
    opts?: Record<string, unknown>,
  ) => void
}

declare global {
  interface Window {
    FB?: FBSdk
    fbAsyncInit?: () => void
  }
}

const APP_ID = process.env.NEXT_PUBLIC_META_APP_ID
const CONFIG_ID = process.env.NEXT_PUBLIC_META_CONFIG_ID

/**
 * Origins Meta uses for the Embedded Signup popup's postMessage events.
 * EXACT match only: `endsWith('facebook.com')` would also accept evilfacebook.com.
 */
const FB_ORIGINS = new Set(['https://www.facebook.com', 'https://web.facebook.com'])

/** How long to wait for the FINISH message after FB.login returns a code. */
const FINISH_WAIT_MS = 5000

type SessionInfo = { waba_id?: string; phone_number_id?: string }

/**
 * Parsed WA_EMBEDDED_SIGNUP message. VERIFY the exact event names against
 * Meta's current Embedded Signup docs; as documented (sessionInfoVersion 3):
 *   { type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { phone_number_id, waba_id, business_id } }
 *   { type: 'WA_EMBEDDED_SIGNUP', event: 'CANCEL', data: { current_step } }
 *   { type: 'WA_EMBEDDED_SIGNUP', event: 'ERROR',  data: { error_message, error_id, session_id } }
 * Older variants use event 'FINISH_ONLY_WABA' / 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'
 * (treated as finish when a waba_id is present).
 */
export type SignupEvent =
  | { kind: 'finish'; info: SessionInfo }
  | { kind: 'cancel'; step?: string }
  | { kind: 'error'; message?: string }
  | null

export function parseSignupMessage(origin: string, raw: unknown): SignupEvent {
  if (!FB_ORIGINS.has(origin)) return null
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      return null // not JSON: ignore
    }
  }
  const msg = data as { type?: string; event?: string; data?: Record<string, unknown> } | null
  if (!msg || msg.type !== 'WA_EMBEDDED_SIGNUP') return null
  const d = msg.data ?? {}
  const event = String(msg.event ?? '')
  if (event === 'CANCEL') {
    return { kind: 'cancel', step: typeof d.current_step === 'string' ? d.current_step : undefined }
  }
  if (event === 'ERROR') {
    return { kind: 'error', message: typeof d.error_message === 'string' ? d.error_message : undefined }
  }
  if (event === 'FINISH' || event.startsWith('FINISH')) {
    return {
      kind: 'finish',
      info: {
        waba_id: d.waba_id != null ? String(d.waba_id) : undefined,
        phone_number_id: d.phone_number_id != null ? String(d.phone_number_id) : undefined,
      },
    }
  }
  return null
}

export function ConnectWhatsApp({ onConnected }: { onConnected?: () => void }) {
  const [sdkReady, setSdkReady] = useState(false)
  const [working, setWorking] = useState(false)
  // Meta delivers the waba_id / phone_number_id through a postMessage
  // event that fires alongside the FB.login callback; we stash it here and
  // resolve any waiter so exchange() never runs before FINISH arrives.
  const sessionInfo = useRef<SessionInfo>({})
  const finishWaiters = useRef<Array<(info: SessionInfo | null) => void>>([])
  const cancelled = useRef(false)

  useEffect(() => {
    if (!APP_ID) return

    // Capture the WABA/phone IDs Meta posts during signup.
    const onMessage = (event: MessageEvent) => {
      const parsed = parseSignupMessage(event.origin, event.data)
      if (!parsed) return
      if (parsed.kind === 'finish') {
        sessionInfo.current = parsed.info
        finishWaiters.current.splice(0).forEach((resolve) => resolve(parsed.info))
      } else if (parsed.kind === 'cancel') {
        cancelled.current = true
        toast.info(
          parsed.step ? `WhatsApp signup cancelled at step: ${parsed.step}` : 'WhatsApp signup cancelled.',
        )
        finishWaiters.current.splice(0).forEach((resolve) => resolve(null))
        setWorking(false)
      } else if (parsed.kind === 'error') {
        cancelled.current = true
        toast.error(parsed.message || 'WhatsApp signup failed. Please try again.')
        finishWaiters.current.splice(0).forEach((resolve) => resolve(null))
        setWorking(false)
      }
    }
    window.addEventListener('message', onMessage)

    // Load the FB SDK once.
    if (window.FB) {
      setSdkReady(true)
    } else {
      window.fbAsyncInit = () => {
        window.FB?.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: true, version: GRAPH_VERSION })
        setSdkReady(true)
      }
      const id = 'facebook-jssdk'
      if (!document.getElementById(id)) {
        const js = document.createElement('script')
        js.id = id
        js.src = 'https://connect.facebook.net/en_US/sdk.js'
        js.async = true
        js.defer = true
        document.body.appendChild(js)
      }
    }

    return () => window.removeEventListener('message', onMessage)
  }, [])

  /** Resolve with the FINISH data (immediately if already received), or null on timeout/cancel. */
  function waitForFinish(): Promise<SessionInfo | null> {
    const have = sessionInfo.current
    if (have.waba_id && have.phone_number_id) return Promise.resolve(have)
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        finishWaiters.current = finishWaiters.current.filter((w) => w !== done)
        resolve(null)
      }, FINISH_WAIT_MS)
      const done = (info: SessionInfo | null) => {
        clearTimeout(timer)
        resolve(info)
      }
      finishWaiters.current.push(done)
    })
  }

  function launch() {
    if (!window.FB || !CONFIG_ID) {
      toast.error('WhatsApp signup is not configured yet. Please try again shortly.')
      return
    }
    setWorking(true)
    sessionInfo.current = {}
    cancelled.current = false

    window.FB.login(
      (response: FBLoginResponse) => {
        const code = response?.authResponse?.code
        if (!code) {
          setWorking(false)
          // Popup closed or permissions denied. The CANCEL event (if Meta sent
          // one) already toasted; otherwise say so, once.
          if (!cancelled.current) toast.info('WhatsApp signup was cancelled or not authorised.')
          return
        }
        void (async () => {
          // FB.login's callback can fire BEFORE the FINISH postMessage. Wait
          // (bounded) for it rather than posting empty IDs to the server.
          const info = await waitForFinish()
          if (!info?.waba_id || !info?.phone_number_id) {
            setWorking(false)
            if (!cancelled.current) {
              toast.error(
                'Meta did not confirm which WhatsApp number was selected. Please try connecting again.',
              )
            }
            return
          }
          await exchange(code, response.authResponse?.signedRequest, info)
        })()
      },
      {
        config_id: CONFIG_ID,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {}, featureType: '', sessionInfoVersion: '3' },
      },
    )
  }

  async function exchange(code: string, signedRequest: string | undefined, info: SessionInfo) {
    try {
      const res = await fetch('/api/whatsapp/embedded-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          // Lets the server learn which Facebook user signed up (verified
          // server-side against our app secret; ignored if absent).
          signed_request: signedRequest,
          waba_id: info.waba_id,
          phone_number_id: info.phone_number_id,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || 'Connection failed')
      if (data.warning) toast.warning(data.warning)
      toast.success('WhatsApp connected! Your number is ready to send.')
      if (!isWalletModeClient()) {
        // meta_direct: Meta bills the customer, so a payment method is required
        // on the WhatsApp Business account before paid messages can go out.
        toast.info(
          'Last step: add a payment method in WhatsApp Manager (Overview > Add payment method) so Meta can bill your message costs.',
          { duration: 15000 },
        )
      }
      onConnected?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to connect WhatsApp')
    } finally {
      setWorking(false)
    }
  }

  if (!APP_ID || !CONFIG_ID) {
    return (
      <Card className="bg-white border-[#e7ece9]">
        <CardContent className="pt-6">
          <h3 className="text-base font-bold text-[#0c1f17]" style={{ fontFamily: 'var(--font-display)' }}>
            Connect WhatsApp
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Self-serve WhatsApp connection isn&apos;t enabled yet. For now, connect your number using
            the API Credentials above, or contact support to get set up.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="bg-white border-[#e7ece9]">
      <CardContent className="pt-6">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#0c1f17]" style={{ fontFamily: 'var(--font-display)' }}>
              Connect WhatsApp in one click
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Link your own WhatsApp Business number through Meta — no developer account needed.
              Takes about 5 minutes.
            </p>
          </div>
          <button
            onClick={launch}
            disabled={!sdkReady || working}
            aria-busy={!sdkReady || working}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
          >
            {working ? (
              <><Loader2 className="size-4 animate-spin" />Connecting…</>
            ) : !sdkReady ? (
              <><Loader2 className="size-4 animate-spin" />Loading...</>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.5 15.3L2 22l4.8-1.5A10 10 0 1 0 12 2Z" /></svg>
                Connect WhatsApp
              </>
            )}
          </button>
        </div>
      </CardContent>
    </Card>
  )
}
