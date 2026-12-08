import { describe, it, expect } from 'vitest'
import { parseHeaderMedia, headerMediaFromAudienceFilter, templateNeedsHeaderMedia } from './header-media'

describe('parseHeaderMedia', () => {
  it('accepts an https image', () => {
    expect(parseHeaderMedia({ type: 'image', url: ' https://x.co/a.png ' })).toEqual({ type: 'image', url: 'https://x.co/a.png' })
  })
  it('rejects http, other types and junk', () => {
    expect(parseHeaderMedia({ type: 'image', url: 'http://x.co/a.png' })).toBeNull()
    expect(parseHeaderMedia({ type: 'document', url: 'https://x.co/a.pdf' })).toBeNull()
    expect(parseHeaderMedia(null)).toBeNull()
    expect(parseHeaderMedia({ type: 'video' })).toBeNull()
  })
})

describe('headerMediaFromAudienceFilter', () => {
  it('reads the stored key', () => {
    expect(headerMediaFromAudienceFilter({ type: 'all', _header_media: { type: 'video', url: 'https://x.co/v.mp4' } }))
      .toEqual({ type: 'video', url: 'https://x.co/v.mp4' })
  })
  it('returns null when absent', () => {
    expect(headerMediaFromAudienceFilter({ type: 'all' })).toBeNull()
  })
})

describe('templateNeedsHeaderMedia', () => {
  it('flags image and video only', () => {
    expect(templateNeedsHeaderMedia('IMAGE')).toBe('image')
    expect(templateNeedsHeaderMedia('video')).toBe('video')
    expect(templateNeedsHeaderMedia('text')).toBeNull()
    expect(templateNeedsHeaderMedia(null)).toBeNull()
  })
})
