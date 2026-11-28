// src/lib/whatsapp/meta-errors.ts
//
// Maps WhatsApp Cloud API error codes to user-readable messages and tells
// callers what to do (A-12, A-25). Pure; no I/O except the optional
// markDisconnectedOnAuthError helper which takes an injected db client.
//
// Codes (VERIFY against https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes):
//   131047  Re-engagement message: more than 24 h since the customer's last reply
//   131026  Message undeliverable (not a WhatsApp user / hasn't accepted terms / old app version)
//   131049  Meta chose not to deliver (healthy-ecosystem engagement limit / marketing frequency)
//   131056  Pair rate limit: too many messages to the same recipient in a short time
//   190     Access token invalid / expired / revoked => reconnect required
//   130429  Cloud API throughput limit reached
//   131048  Spam rate limit hit on the number

export interface MappedMetaError {
  code: number | null
  /** User-readable message safe to show in UI. */
  userMessage: string
  /** Suggested HTTP status for our own API response. */
  httpStatus: number
  /** Stable machine code for clients. */
  appCode:
    | 'WINDOW_CLOSED'
    | 'UNDELIVERABLE'
    | 'NOT_DELIVERED_BY_META'
    | 'PAIR_RATE_LIMIT'
    | 'TOKEN_INVALID'
    | 'THROTTLED'
    | 'META_ERROR'
  /** True when the stored token is unusable and the tenant must reconnect. */
  needsReconnect: boolean
}

export function extractMetaErrorCode(err: unknown): number | null {
  const direct = (err as { code?: unknown })?.code
  if (typeof direct === 'number') return direct
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  // Fall back to "(#131047)" style fragments that Meta puts into messages.
  const m = msg.match(/\(#(\d{3,6})\)/) || msg.match(/\bcode[:= ]+(\d{3,6})\b/i)
  return m ? Number(m[1]) : null
}

export function mapMetaError(err: unknown): MappedMetaError {
  const code = extractMetaErrorCode(err)
  const raw = err instanceof Error ? err.message : 'Unknown Meta API error'
  switch (code) {
    case 131047:
      return {
        code, appCode: 'WINDOW_CLOSED', httpStatus: 409, needsReconnect: false,
        userMessage:
          'The 24-hour reply window is closed (the customer has not messaged in the last 24 hours). Send an approved template message instead.',
      }
    case 131026:
      return {
        code, appCode: 'UNDELIVERABLE', httpStatus: 422, needsReconnect: false,
        userMessage:
          'This message could not be delivered. The number may not be on WhatsApp, or the customer has not accepted the WhatsApp terms.',
      }
    case 131049:
      return {
        code, appCode: 'NOT_DELIVERED_BY_META', httpStatus: 422, needsReconnect: false,
        userMessage:
          'WhatsApp chose not to deliver this message to protect the user experience (marketing message limit for this recipient). Try again later or use a utility template.',
      }
    case 131056:
      return {
        code, appCode: 'PAIR_RATE_LIMIT', httpStatus: 429, needsReconnect: false,
        userMessage:
          'Too many messages were sent to this same customer in a short time. Wait a little before sending again.',
      }
    case 190:
      return {
        code, appCode: 'TOKEN_INVALID', httpStatus: 401, needsReconnect: true,
        userMessage:
          'Your WhatsApp connection has expired or was revoked. Please reconnect WhatsApp in Settings.',
      }
    case 130429:
    case 131048:
      return {
        code, appCode: 'THROTTLED', httpStatus: 429, needsReconnect: false,
        userMessage: 'WhatsApp is rate-limiting this number right now. Please retry shortly.',
      }
    default:
      return { code, appCode: 'META_ERROR', httpStatus: 502, needsReconnect: false, userMessage: raw }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

/**
 * Graph error 190 => the token is dead. Flip the tenant's whatsapp_config to
 * 'disconnected' (token column left intact so the owner can see which number
 * it was; sends are blocked by status). Returns true if it applied.
 * Never throws; never logs the token.
 */
export async function markDisconnectedOnAuthError(
  db: Db,
  match: { configId?: string | null; userId?: string | null },
  err: unknown,
): Promise<boolean> {
  if (!mapMetaError(err).needsReconnect) return false
  try {
    let q = db
      .from('whatsapp_config')
      .update({ status: 'disconnected', updated_at: new Date().toISOString() })
    if (match.configId) q = q.eq('id', match.configId)
    else if (match.userId) q = q.eq('user_id', match.userId)
    else return false
    const { error } = await q
    if (error) console.warn('[meta-errors] could not flag config disconnected:', error.message)
    return !error
  } catch (e) {
    console.warn('[meta-errors] markDisconnectedOnAuthError failed:', e instanceof Error ? e.message : 'unknown')
    return false
  }
}
