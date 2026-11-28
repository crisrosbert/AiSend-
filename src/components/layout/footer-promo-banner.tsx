'use client'

import { useState } from 'react'

/**
 * The footer's promotional banner image. Renders the banner once it loads;
 * renders nothing when `src` is empty or the URL 404s (no placeholder panel).
 */
export function FooterPromoBanner({
  href,
  src,
  alt,
}: {
  href: string
  src?: string
  alt: string
}) {
  const [loaded, setLoaded] = useState(false)

  if (!src) return null

  return (
    <a className="block w-full mb-14" href={href} style={loaded ? undefined : { display: 'none' }}>
      {src ? (
        // Pasted-in URL, any host; next/image would need it added to remotePatterns.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="w-full h-auto rounded-2xl shadow-2xl border border-neutral-100"
          src={src}
          alt={alt}
          hidden={!loaded}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      ) : null}

    </a>
  )
}
