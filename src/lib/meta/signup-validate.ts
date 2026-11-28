// src/lib/meta/signup-validate.ts
//
// Server-side validation of what the browser claims after Embedded Signup (A-08).
// The WABA id and phone number id arrive from a window.postMessage, i.e. from
// the client. Before they are written to whatsapp_config we ask Meta whether
// the token we just obtained really grants access to that WABA and whether that
// phone number really belongs to it. Otherwise a client could post another
// tenant's phone_number_id and hijack its inbound webhooks.
//
// VERIFY against Meta docs: debug_token `granular_scopes[].target_ids` for
// whatsapp_business_management lists the WABA ids shared during Embedded
// Signup; GET /{waba_id}/phone_numbers lists the numbers of a WABA.
//
// Never logs or returns the token or the app secret.

export type SignupValidation =
  | { ok: true }
  | { ok: false; status: 400 | 403 | 502; error: string }

interface GranularScope {
  scope?: string
  target_ids?: Array<string | number>
}

export interface DebugTokenData {
  is_valid?: boolean
  app_id?: string | number
  type?: string
  user_id?: string | number
  granular_scopes?: GranularScope[]
  scopes?: string[]
}

/** Pure: does debug_token data prove this token can manage `wabaId`? */
export function debugTokenGrantsWaba(
  data: DebugTokenData | null | undefined,
  wabaId: string,
  appId: string,
): SignupValidation {
  if (!data || data.is_valid !== true) {
    return { ok: false, status: 403, error: 'Meta reports this access token is not valid.' }
  }
  if (data.app_id != null && String(data.app_id) !== String(appId)) {
    return { ok: false, status: 403, error: 'This token was issued to a different app.' }
  }
  const wanted = (data.granular_scopes ?? []).filter(
    (g) => g.scope === 'whatsapp_business_management',
  )
  const targets = new Set(wanted.flatMap((g) => (g.target_ids ?? []).map((t) => String(t))))
  if (!targets.has(String(wabaId))) {
    return {
      ok: false,
      status: 403,
      error: 'The access token does not grant management of the WhatsApp Business Account returned by signup.',
    }
  }
  return { ok: true }
}

export async function validateSignupIds(opts: {
  accessToken: string
  appId: string
  appSecret: string
  wabaId: string
  phoneNumberId: string
  graphBase: string
  fetchFn?: typeof fetch
}): Promise<SignupValidation & { debugData?: DebugTokenData }> {
  const { accessToken, appId, appSecret, wabaId, phoneNumberId, graphBase, fetchFn = fetch } = opts

  // IDs are interpolated into URLs: accept digits only.
  if (!/^\d{5,25}$/.test(wabaId) || !/^\d{5,25}$/.test(phoneNumberId)) {
    return { ok: false, status: 400, error: 'Invalid WhatsApp Business Account or phone number id.' }
  }

  // 1) debug_token with the app token.
  let data: DebugTokenData | undefined
  try {
    const url =
      `${graphBase}/debug_token` +
      `?input_token=${encodeURIComponent(accessToken)}` +
      `&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`
    const res = await fetchFn(url)
    if (!res.ok) {
      return { ok: false, status: 502, error: `Could not verify the access token with Meta (HTTP ${res.status}).` }
    }
    const body = (await res.json().catch(() => null)) as { data?: DebugTokenData } | null
    data = body?.data
  } catch {
    // Do not echo the error: transport errors can embed the URL (app secret).
    return { ok: false, status: 502, error: 'Could not reach Meta to verify the access token.' }
  }
  const scopeCheck = debugTokenGrantsWaba(data, wabaId, appId)
  if (!scopeCheck.ok) return scopeCheck

  // 2) phone_number_id must belong to that WABA.
  try {
    let next: string | null =
      `${graphBase}/${wabaId}/phone_numbers?fields=id&limit=100`
    for (let page = 0; page < 10 && next; page++) {
      const res: Response = await fetchFn(next, { headers: { Authorization: `Bearer ${accessToken}` } })
      if (!res.ok) {
        return { ok: false, status: 502, error: `Could not list the phone numbers of this WhatsApp account (HTTP ${res.status}).` }
      }
      const body = (await res.json().catch(() => null)) as {
        data?: Array<{ id?: string | number }>
        paging?: { next?: string }
      } | null
      if ((body?.data ?? []).some((p) => String(p.id) === String(phoneNumberId))) {
        return { ok: true, debugData: data }
      }
      next = body?.paging?.next ?? null
    }
  } catch {
    return { ok: false, status: 502, error: 'Could not reach Meta to verify the phone number.' }
  }
  return {
    ok: false,
    status: 403,
    error: 'This phone number does not belong to the WhatsApp Business Account returned by signup.',
  }
}
