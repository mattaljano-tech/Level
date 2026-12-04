import { useEffect, useRef, useState } from 'react'
import { Play } from '@phosphor-icons/react'
import type { ExerciseMedia } from '../data/media'

/*
 * Videon hämtas som en helhet med fetch() (via service workerns cache) och
 * spelas från en blob-adress. Då fungerar den offline även i Safari, som
 * annars ber om delar av filen (Range) som inte går att svara på från cachen.
 */
const blobs = new Map<string, Promise<string>>()

function loadVideo(url: string): Promise<string> {
  let p = blobs.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.blob()
      })
      .then((b) => URL.createObjectURL(b))
      .catch(() => {
        blobs.delete(url)
        return url
      })
    blobs.set(url, p)
  }
  return p
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export function ExerciseVideo({ media, name }: { media: ExerciseMedia; name: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [still] = useState(prefersReducedMotion)
  const [playing, setPlaying] = useState(!still)

  useEffect(() => {
    let alive = true
    loadVideo(media.video).then((u) => alive && setSrc(u))
    return () => {
      alive = false
    }
  }, [media.video])

  useEffect(() => {
    const v = ref.current
    if (!v || !src) return
    if (playing) v.play().catch(() => setPlaying(false))
    else v.pause()
  }, [src, playing])

  return (
    <div className="ex-video">
      <video
        ref={ref}
        src={src ?? undefined}
        poster={media.poster}
        muted
        loop
        playsInline
        preload="auto"
        aria-label={`${name}, video som visar rörelsen`}
        onClick={() => setPlaying((p) => !p)}
      />
      {!playing && (
        <button type="button" className="ex-video-play" onClick={() => setPlaying(true)} aria-label={`Spela upp ${name}`}>
          <Play weight="fill" />
        </button>
      )}
    </div>
  )
}
