/**
 * OPT-OUT / OPT-IN KEYWORD DETECTION (single keyword list for the whole app)
 * Pure utility: no imports, no Supabase, no side effects.
 * Safe to import anywhere (client or server).
 *
 * Matching is WHOLE-MESSAGE only (after trimming, lower-casing, stripping
 * punctuation/emoji at the edges and an optional "please"). So:
 *   "STOP"                  -> opt out
 *   "Stop."                 -> opt out
 *   "please unsubscribe"    -> opt out
 *   "stopped being rude"    -> NOT an opt-out
 *   "stop being rude"       -> NOT an opt-out
 *   "cancel my order"       -> NOT an opt-out
 *
 * Re-subscribing requires an EXPLICIT keyword (START / SUBSCRIBE / UNSTOP ...).
 * A plain "yes" / "ha" / "haan" must never re-subscribe someone.
 */

const OPT_OUT_KEYWORDS = new Set([
  'stop', 'stopall', 'stop all', 'unsubscribe', 'cancel', 'end', 'quit',
  'opt out', 'opt-out', 'optout', 'remove me', 'no more',
  "don't message", 'dont message', 'do not message',
  'stop messaging', 'stop messaging me', 'stop sending', 'stop messages',
  'block',
  'mujhe mat bhejo', 'band karo', 'rokna', 'ruko',
])

// Deliberately NO 'yes' / 'ha' / 'haan' / 'ok': those are ordinary replies.
const OPT_IN_KEYWORDS = new Set([
  'start', 'unstop', 'subscribe', 'optin', 'opt in', 'opt-in', 'shuru karo',
])

export interface OptOutResult {
  isOptOut: boolean
  isOptIn: boolean
  keyword: string | null
}

/** Lower-case, strip edge punctuation/emoji, collapse spaces, drop a leading/trailing "please". */
export function normaliseKeywordText(text: string): string {
  let t = text
    .toLowerCase()
    // keep letters/numbers (any script), spaces, apostrophe and hyphen; everything else -> space
    .replace(/[^\p{L}\p{N}\s'’-]/gu, ' ')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  t = t.replace(/^(please|pls|plz) /, '').replace(/ (please|pls|plz)$/, '')
  return t.trim()
}

export function detectOptOutKeyword(text: string | null | undefined): OptOutResult {
  if (!text) return { isOptOut: false, isOptIn: false, keyword: null }

  const normalised = normaliseKeywordText(text)
  if (!normalised) return { isOptOut: false, isOptIn: false, keyword: null }

  if (OPT_OUT_KEYWORDS.has(normalised)) {
    return { isOptOut: true, isOptIn: false, keyword: normalised }
  }
  if (OPT_IN_KEYWORDS.has(normalised)) {
    return { isOptOut: false, isOptIn: true, keyword: normalised }
  }
  return { isOptOut: false, isOptIn: false, keyword: null }
}
