import { useEffect, useState } from 'react'
import { LOGO_LETTERS, LOGO_V, LOGO_VIEWBOX } from './logo-path'

const SEEN = 'level.intro'

function shouldShow() {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return !sessionStorage.getItem(SEEN)
  } catch {
    return false
  }
}

/**
 * Öppningsanimation: logotypen står där startskärmen slutade, V:et lyfter,
 * ett orange streck dras ut under ordet och "UP" tonar fram – sedan glider appen in.
 * Visas en gång per gång appen öppnas. Tryck för att hoppa över.
 */
export function Intro() {
  const [show, setShow] = useState(() => {
    const v = shouldShow()
    // Startsidans inglidning väntar tills animationen är klar
    if (v) document.documentElement.classList.add('has-intro')
    return v
  })
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!show) return
    try {
      sessionStorage.setItem(SEEN, '1')
    } catch {
      /* ignoreras */
    }
    const t1 = window.setTimeout(() => setLeaving(true), 1250)
    const t2 = window.setTimeout(() => setShow(false), 1600)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [show])

  if (!show) return null
  return (
    <div
      className={leaving ? 'intro intro--leave' : 'intro'}
      onClick={() => {
        setLeaving(true)
        window.setTimeout(() => setShow(false), 250)
      }}
      aria-hidden
    >
      <div className="intro-mark">
        <svg viewBox={LOGO_VIEWBOX} className="intro-logo">
          {LOGO_LETTERS.map((d, i) => (
            <path key={i} d={d} className="intro-letter" style={{ animationDelay: `${i * 45}ms` }} />
          ))}
          <path d={LOGO_V} className="intro-v" />
        </svg>
        <span className="intro-bar" />
        <span className="intro-up">UP</span>
      </div>
    </div>
  )
}
