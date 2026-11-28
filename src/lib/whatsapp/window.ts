// src/lib/whatsapp/window.ts
//
// WhatsApp 24-hour customer service window (A-12). Free-form messages
// (text, media, interactive) may only be sent within 24 h of the customer's
// LAST INBOUND message; outside it only approved templates are allowed.
// VERIFY the current window rules on Meta's docs.

export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000

/** Pure: is `lastInboundAt` within the window at `nowMs`? Null/invalid => closed. */
export function isWithinServiceWindow(
  lastInboundAt: string | Date | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!lastInboundAt) return false
  const t = lastInboundAt instanceof Date ? lastInboundAt.getTime() : Date.parse(lastInboundAt)
  if (!Number.isFinite(t)) return false
  // A timestamp slightly in the future (clock skew) still counts as inbound "now".
  return nowMs - t <= SERVICE_WINDOW_MS
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

/** Timestamp of the newest customer-sent message in a conversation, or null. */
export async function getLastInboundAt(db: Db, conversationId: string): Promise<string | null> {
  const { data } = await db
    .from('messages')
    .select('created_at')
    .eq('conversation_id', conversationId)
    .eq('sender_type', 'customer')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data?.created_at ?? null
}

/** True if the customer messaged in this conversation within the last 24 h. */
export async function isConversationInWindow(db: Db, conversationId: string): Promise<boolean> {
  return isWithinServiceWindow(await getLastInboundAt(db, conversationId))
}
