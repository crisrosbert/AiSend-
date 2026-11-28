import { parseVideoUrl } from '@/lib/video-embed'

/**
 * A video on a marketing page.
 *
 * Paste a link as `src` and it renders the right player: a YouTube,
 * Vimeo or Instagram Reel link becomes an embedded player, and a direct
 * .mp4 / .webm link becomes a native <video>. Leave `src` empty — or paste something that is
 * not a video, and it renders nothing (no placeholder panel).
 *
 * No client JS: the link is parsed on the server and the page ships plain
 * markup. Iframes are `loading="lazy"`, so a video below the fold costs
 * nothing until the visitor scrolls to it.
 */

interface VideoSlotProps {
  /** Paste the video link here: YouTube, Vimeo, or a direct video file. */
  src?: string
  /** Accessible name for the player, e.g. "WhatsApp API setup walkthrough". */
  title: string
  /** Shown on the stand-in panel, e.g. "Setup video". */
  label: string
  /** Optional poster image for a direct video file. */
  poster?: string
  /** 9:16 instead of 16:9 — for YouTube Shorts and Instagram Reels. */
  portrait?: boolean
  /**
   * Public-facing stand-in: the title and "coming soon" instead of the
   * paste-a-link instructions. Use it where visitors see the page before the
   * video has been added.
   */
  quiet?: boolean
}

export function VideoSlot({ src, title, label, poster, portrait, quiet }: VideoSlotProps) {
  const video = parseVideoUrl(src)
  const shape = portrait ? ' vidslot--portrait' : ''

  if (video.kind === 'iframe') {
    return (
      <div className={`vidslot is-loaded${shape}`}>
        <iframe
          className="vidslot__frame"
          src={video.src}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }

  if (video.kind === 'file') {
    return (
      <div className={`vidslot is-loaded${shape}`}>
        <video
          className="vidslot__frame"
          src={video.src}
          poster={poster || undefined}
          controls
          playsInline
          preload="metadata"
          aria-label={title}
        />
      </div>
    )
  }

  // No valid video link: render nothing (no placeholder panel on public pages).
  return null
}
