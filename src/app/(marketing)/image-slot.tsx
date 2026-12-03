'use client'

import { useCallback, useState } from 'react'

/**
 * A picture on a marketing page.
 *
 * Give it a `src` and it renders the image once it has decoded. Leave `src`
 * empty, or point it at a link that 404s, and it renders nothing (no
 * placeholder panel, no broken-image icon).
 */

type Variant = 'bleed' | 'flush' | 'plain'

interface ImageSlotProps {
  /** Paste the image URL here. Everything else can stay as it is. */
  src?: string
  alt: string
  /** Shown on the stand-in panel, e.g. "Hero image". */
  label: string
  /** Guidance shown on the stand-in, e.g. "1200 × 900 · PNG, JPG or WebP". */
  dimensions: string
  /**
   * bleed — sits flush against the bottom edge of a band
   * flush — fills the top of a card that has text underneath
   * plain — transparent, for a wide scene on a tinted background
   */
  variant?: Variant
  /** Height of the stand-in only; a loaded image sets its own height. */
  minHeight?: number
}

export function ImageSlot({
  src,
  alt,
  variant,
}: ImageSlotProps) {
  // Start as "no image" and only flip once one actually decodes, so a
  // blocked or missing file can never leave a broken icon on the page.
  const [loaded, setLoaded] = useState(false)

  // The browser can finish loading the image before React attaches onLoad
  // (the HTML is server-rendered), and onLoad then never fires. A ref callback
  // runs when the element is attached, so it can catch an image that is
  // already complete.
  const imgRef = useCallback((img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true)
  }, [])

  // No image configured: render nothing at all. Public pages must never show
  // developer placeholders or empty gaps.
  if (!src) return null

  const className = [
    'imgslot',
    variant ? `imgslot--${variant}` : '',
    loaded ? 'is-loaded' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={className} style={loaded ? undefined : { display: 'none' }}>
      {src ? (
        // A plain <img> on purpose, not next/image. These URLs are pasted
        // in by hand and can point anywhere, and next/image refuses any
        // host missing from images.remotePatterns — which would mean
        // editing next.config every time a picture changes. The CSP
        // already allows https: images, so this works with no config.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          className="imgslot__img"
          src={src}
          alt={alt}
          hidden={!loaded}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      ) : null}

    </div>
  )
}
