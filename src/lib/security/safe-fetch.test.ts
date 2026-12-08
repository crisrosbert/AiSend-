// src/lib/security/safe-fetch.test.ts
//
// These are the cases that matter for SSRF: private and metadata addresses,
// a public-looking name that resolves to a private address, and a redirect
// that lands on a private address.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

const lookupMock = vi.fn()
vi.mock('node:dns/promises', () => ({
  lookup: (...args: unknown[]) => lookupMock(...args),
}))

import { isBlockedIp, assertPublicHost, safeFetch, UnsafeUrlError } from './safe-fetch'

beforeEach(() => {
  lookupMock.mockReset()
  lookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }])
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isBlockedIp', () => {
  it('blocks private, loopback, link-local and metadata addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      '::ffff:10.0.0.1',
      '::ffff:127.0.0.1',
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true)
    }
  })

  it('allows ordinary public addresses', () => {
    for (const ip of ['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111']) {
      expect(isBlockedIp(ip), ip).toBe(false)
    }
  })

  it('refuses something that is not an IP', () => {
    expect(isBlockedIp('example.com')).toBe(true)
  })
})

describe('assertPublicHost', () => {
  it('refuses localhost-style names without a lookup', async () => {
    await expect(assertPublicHost('localhost')).rejects.toBeInstanceOf(UnsafeUrlError)
    await expect(assertPublicHost('db.internal')).rejects.toBeInstanceOf(UnsafeUrlError)
    expect(lookupMock).not.toHaveBeenCalled()
  })

  it('refuses a public-looking name that resolves to a private address', async () => {
    lookupMock.mockResolvedValue([{ address: '10.0.0.5', family: 4 }])
    await expect(assertPublicHost('looks-public.example.com')).rejects.toBeInstanceOf(UnsafeUrlError)
  })

  it('refuses when ANY returned address is private', async () => {
    lookupMock.mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
      { address: '169.254.169.254', family: 4 },
    ])
    await expect(assertPublicHost('mixed.example.com')).rejects.toBeInstanceOf(UnsafeUrlError)
  })

  it('refuses a name that does not resolve', async () => {
    lookupMock.mockRejectedValue(new Error('ENOTFOUND'))
    await expect(assertPublicHost('nope.example.com')).rejects.toBeInstanceOf(UnsafeUrlError)
  })

  it('accepts a name that resolves to a public address', async () => {
    await expect(assertPublicHost('example.com')).resolves.toBeUndefined()
  })
})

describe('safeFetch', () => {
  it('refuses non-http(s), logins in the address, and unusual ports without fetching', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    for (const url of [
      'file:///etc/passwd',
      'ftp://example.com/x',
      'https://user:pass@example.com/',
      'https://example.com:8080/',
      'not a url',
    ]) {
      await expect(safeFetch(url), url).rejects.toBeInstanceOf(UnsafeUrlError)
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('refuses plain http when httpsOnly is set', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    await expect(safeFetch('http://example.com/a.jpg', { httpsOnly: true })).rejects.toBeInstanceOf(
      UnsafeUrlError,
    )
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('returns the response for a public address', async () => {
    const response = { ok: true, status: 200, headers: { get: () => null } } as unknown as Response
    vi.stubGlobal('fetch', vi.fn(async () => response))
    await expect(safeFetch('https://example.com/a.jpg')).resolves.toBe(response)
  })

  it('does not request a redirect target that is private', async () => {
    const fetchSpy = vi.fn(async () => ({
      ok: false,
      status: 302,
      headers: { get: (k: string) => (k.toLowerCase() === 'location' ? 'http://169.254.169.254/latest/meta-data' : null) },
    })) as unknown as typeof fetch
    vi.stubGlobal('fetch', fetchSpy)

    await expect(safeFetch('https://example.com/start')).rejects.toBeInstanceOf(UnsafeUrlError)
    // Only the first (public) URL was requested; the private hop never was.
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('follows a redirect to another public address', async () => {
    const final = { ok: true, status: 200, headers: { get: () => null } } as unknown as Response
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 301,
        headers: { get: (k: string) => (k.toLowerCase() === 'location' ? 'https://www.example.com/final' : null) },
      })
      .mockResolvedValueOnce(final)
    vi.stubGlobal('fetch', fetchSpy)

    await expect(safeFetch('https://example.com/start')).resolves.toBe(final)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('gives up after too many redirects', async () => {
    const loop = {
      ok: false,
      status: 302,
      headers: { get: (k: string) => (k.toLowerCase() === 'location' ? 'https://example.com/again' : null) },
    }
    vi.stubGlobal('fetch', vi.fn(async () => loop))
    await expect(safeFetch('https://example.com/start')).rejects.toBeInstanceOf(UnsafeUrlError)
  })

  it('sends method and body for a POST to a public address', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, ok: true, headers: new Headers() })
    vi.stubGlobal('fetch', fetchMock)
    await safeFetch('https://example.com/hook', { method: 'POST', body: '{"a":1}', httpsOnly: true })
    const init = fetchMock.mock.calls[0][1]
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"a":1}')
    expect(init.redirect).toBe('manual')
  })

  it('refuses a POST to a private address without fetching', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      safeFetch('https://169.254.169.254/latest/meta-data', { method: 'POST', body: '{}', httpsOnly: true }),
    ).rejects.toBeInstanceOf(UnsafeUrlError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not follow a redirect for a POST', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 307,
      ok: false,
      headers: new Headers({ location: 'https://other.example.com/x' }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      safeFetch('https://example.com/hook', { method: 'POST', body: '{}', httpsOnly: true }),
    ).rejects.toBeInstanceOf(UnsafeUrlError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
