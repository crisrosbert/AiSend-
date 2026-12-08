// src/lib/security/safe-fetch.ts
//
// Fetching a URL that a USER typed (a template header image, a website to
// read, a catalog page) is a server-side request forgery risk: the address
// can point at something only our servers can reach, such as the cloud
// metadata service (169.254.169.254, which serves instance credentials) or
// an internal admin panel.
//
// A hostname check on the text of the URL is not enough:
//   • "evil.example.com" can simply resolve to 10.0.0.5, so the NAME looks
//     public while the ADDRESS is private. This file resolves the name and
//     checks every address it returns.
//   • A public page can answer with a redirect to a private address.
//     `redirect: 'follow'` fetches that address before we get to look at
//     it. This file follows redirects itself and checks each hop first.
//
// Known limit: the address is checked, then the HTTP client resolves the
// name again to connect. A hostile DNS server that answers differently the
// second time (DNS rebinding) could slip past. Closing that fully means
// connecting to the checked IP directly; that needs a custom HTTP agent and
// is a larger change. This removes the common, practical attacks.

import { lookup } from 'node:dns/promises'
import net from 'node:net'

/** Thrown when a URL is refused for safety (not for being unreachable). */
export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsafeUrlError'
  }
}

function blockedIPv4(ip: string): boolean {
  const [a, b, c] = ip.split('.').map(Number)
  if (a === 0 || a === 10 || a === 127) return true // this-network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true // carrier-grade NAT
  if (a === 169 && b === 254) return true // link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // private
  if (a === 192 && b === 168) return true // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true // benchmarking
  if (a === 198 && b === 51 && c === 100) return true // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true // TEST-NET-3
  if (a >= 224) return true // multicast, reserved, broadcast
  return false
}

function blockedIPv6(ip: string): boolean {
  const l = ip.toLowerCase()
  if (l === '::' || l === '::1') return true
  // IPv4 written inside IPv6 ("::ffff:10.0.0.1") must follow the IPv4 rules.
  const mapped = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return blockedIPv4(mapped[1])
  if (l.startsWith('::ffff:')) return true // hex form of the same thing; refuse
  if (/^f[cd]/.test(l)) return true // unique local fc00::/7
  if (/^fe[89ab]/.test(l)) return true // link-local fe80::/10
  if (/^ff/.test(l)) return true // multicast
  if (l.startsWith('64:ff9b:')) return true // NAT64
  if (l.startsWith('2001:db8')) return true // documentation
  return false
}

/** True when an IP literal is private, loopback, link-local or otherwise not public. */
export function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip)
  if (version === 4) return blockedIPv4(ip)
  if (version === 6) return blockedIPv6(ip)
  return true // not an IP at all: refuse rather than guess
}

/**
 * Throws UnsafeUrlError unless every address this hostname resolves to is public.
 */
export async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new UnsafeUrlError('Address is not public')
  }
  if (net.isIP(host)) {
    if (isBlockedIp(host)) throw new UnsafeUrlError('Address is not public')
    return
  }
  let addresses: { address: string }[]
  try {
    addresses = await lookup(host, { all: true })
  } catch {
    throw new UnsafeUrlError('Address could not be resolved')
  }
  if (addresses.length === 0 || addresses.some((a) => isBlockedIp(a.address))) {
    throw new UnsafeUrlError('Address is not public')
  }
}

export interface SafeFetchOptions {
  headers?: Record<string, string>
  /** Caller's abort signal. If absent, `timeoutMs` is used. */
  signal?: AbortSignal
  timeoutMs?: number
  /** Refuse plain http. */
  httpsOnly?: boolean
  maxRedirects?: number
  /** HTTP method (default GET). Redirects are refused for anything but GET/HEAD. */
  method?: string
  body?: string
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

/**
 * `fetch` for user-supplied URLs. Resolves and checks the address before
 * every request, follows redirects itself (max 3 by default) and checks each
 * hop before it is requested. Only the default ports (80, 443) are allowed.
 *
 * Throws UnsafeUrlError when a URL is refused. Network failures and timeouts
 * throw as `fetch` does.
 */
export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<Response> {
  const { headers, httpsOnly = false, maxRedirects = 3, method = 'GET', body } = options
  const isRead = method === 'GET' || method === 'HEAD'
  const signal = options.signal ?? AbortSignal.timeout(options.timeoutMs ?? 10_000)

  let current: URL
  try {
    current = new URL(rawUrl.trim())
  } catch {
    throw new UnsafeUrlError('Not a valid address')
  }

  for (let hop = 0; ; hop++) {
    if (current.protocol !== 'https:' && !(current.protocol === 'http:' && !httpsOnly)) {
      throw new UnsafeUrlError(httpsOnly ? 'Only https addresses are allowed' : 'Only http and https addresses are allowed')
    }
    if (current.username || current.password) {
      throw new UnsafeUrlError('Addresses with a login are not allowed')
    }
    if (current.port && current.port !== '80' && current.port !== '443') {
      throw new UnsafeUrlError('Only the standard web ports are allowed')
    }
    await assertPublicHost(current.hostname)

    const res = await fetch(current.toString(), {
      method,
      headers,
      body: isRead ? undefined : body,
      signal,
      redirect: 'manual',
    })

    // Defensive about the response shape: tests stub fetch with plain objects.
    const status = typeof res.status === 'number' ? res.status : 200
    const location = res.headers?.get?.('location') ?? null
    if (REDIRECT_STATUSES.has(status) && location) {
      if (!isRead) throw new UnsafeUrlError('Redirects are not allowed for this request')
      if (hop >= maxRedirects) throw new UnsafeUrlError('Too many redirects')
      try {
        current = new URL(location, current)
      } catch {
        throw new UnsafeUrlError('Bad redirect address')
      }
      continue
    }
    return res
  }
}

/**
 * Read a response body up to `maxBytes`. Returns null when it is larger, and
 * stops reading at the limit so a huge file is never held in memory.
 */
export async function readCapped(res: Response, maxBytes: number): Promise<ArrayBuffer | null> {
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > maxBytes) {
    await res.body?.cancel().catch(() => {})
    return null
  }
  if (!res.body) return new ArrayBuffer(0)

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const out = new ArrayBuffer(total)
  const view = new Uint8Array(out)
  let offset = 0
  for (const chunk of chunks) {
    view.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}
