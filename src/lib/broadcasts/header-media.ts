// Header image / video for a broadcast.
//
// WHY: a template whose header is an image or video needs that media attached
// to EVERY message when it is sent. The sample used at approval time does not
// count. Without it Meta rejects each send, so the whole broadcast shows
// "Failed". The chosen media is stored inside broadcasts.audience_filter under
// HEADER_MEDIA_KEY, so scheduled sends and "Resume" send the same media.

export const HEADER_MEDIA_KEY = '_header_media'

export interface HeaderMedia {
  type: 'image' | 'video'
  url: string
}

/** Returns a safe HeaderMedia, or null for anything missing or malformed. */
export function parseHeaderMedia(input: unknown): HeaderMedia | null {
  if (!input || typeof input !== 'object') return null
  const { type, url } = input as { type?: unknown; url?: unknown }
  if (type !== 'image' && type !== 'video') return null
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  // Meta fetches this URL itself, so it must be a public https link.
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return null
  return { type, url: trimmed }
}

/** Reads the stored header media back out of a broadcast's audience_filter. */
export function headerMediaFromAudienceFilter(filter: unknown): HeaderMedia | null {
  if (!filter || typeof filter !== 'object') return null
  return parseHeaderMedia((filter as Record<string, unknown>)[HEADER_MEDIA_KEY])
}

/** Does this template need media attached at send time? */
export function templateNeedsHeaderMedia(headerType: string | null | undefined): 'image' | 'video' | null {
  const t = (headerType ?? '').toLowerCase()
  return t === 'image' || t === 'video' ? t : null
}
