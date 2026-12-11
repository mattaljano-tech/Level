import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { CaretDown, X } from '@phosphor-icons/react'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { today, weekStart } from '../logic/dates'
import { programPosition } from '../logic/program'
import { ACTIVE_KEY, type ActiveState } from '../logic/active'
import { useProfile } from '../profile'
import { useRoute, type Route } from '../router'
import { pickNudge, PAGE_LABEL, type CoachPage, type Nudge } from './nudges'
import { markSeen, useCoachPrefs } from './store'
import { V_PATH, V_VIEWBOX } from './vmark'

/*
 * Den flytande coachen. Eget lager: läser data, skriver aldrig träningsdata.
 * Milstolpe 1: avatar, regelbaserade bubblor och chattarket – utan AI.
 */

const SHOW_AFTER_MS = 1500
const HIDE_AFTER_MS = 12000

function pageOf({ tab, sub }: Route): CoachPage {
  if (tab === 'hem') return sub === 'kropp' ? 'kropp' : 'hem'
  return tab
}

function Orb({ size, dot }: { size: number; dot?: boolean }) {
  return (
    <span className="coach-orb" style={{ width: size, height: size }} aria-hidden>
      <span className="coach-orb-dash" />
      <svg className="coach-orb-arc" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="28.5" />
      </svg>
      <span className="coach-orb-core">
        <svg viewBox={V_VIEWBOX}>
          <path fill="currentColor" d={V_PATH} />
        </svg>
      </span>
      {dot && <span className="coach-orb-dot" />}
    </span>
  )
}

function CoachDock() {
  const profile = useProfile()
  const route = useRoute()
  const page = pageOf(route)
  const prefs = useCoachPrefs()
  const now = today()

  const workouts = useLive(() => db.workouts.toArray(), []) ?? []
  const sets = useLive(() => db.sets.toArray(), [])
  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const waist = useLive(() => db.waist.toArray(), []) ?? []
  const daily = useLive(() => db.daily.get(now), [now])
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const activeId = active?.workoutId ?? null

  const [open, setOpen] = useState(false)
  const [bubble, setBubble] = useState<Nudge | null>(null)

  // Vänta tills seten laddats så att bubblan bygger på all data
  const nudge = sets ? pickNudge(page, { profile, workouts, sets, weighins, waist, daily, activeWorkoutId: activeId }, now) : null
  const fresh = nudge && !prefs.seen.includes(nudge.id) ? nudge : null

  // Ny sida = ny chans till en bubbla; aldrig under ett pass eller när chatten är öppen
  useEffect(() => setBubble(null), [page])
  useEffect(() => {
    if (!fresh || open || activeId != null || bubble) return
    const t = window.setTimeout(() => {
      setBubble(fresh)
      markSeen(fresh.id)
    }, SHOW_AFTER_MS)
    return () => window.clearTimeout(t)
  }, [fresh?.id, open, activeId, bubble])
  useEffect(() => {
    if (!bubble) return
    const t = window.setTimeout(() => setBubble(null), HIDE_AFTER_MS)
    return () => window.clearTimeout(t)
  }, [bubble])

  // Extra luft längst ned på sidorna så avataren aldrig täcker innehåll
  useEffect(() => {
    const root = document.documentElement
    root.dataset.coach = '1'
    return () => {
      delete root.dataset.coach
    }
  }, [])

  const { week } = programPosition(profile.startDate, now)
  const ws = weekStart(now)
  const thisWeek = workouts.filter((w) => w.endedAt && w.date >= ws).length

  return (
    <>
      <div className="coach-dock">
        {bubble && !open && (
          <div className="coach-bubble" role="status">
            <div className="coach-bubble-head">
              <span className="coach-pulse" aria-hidden />
              <span className="coach-kicker">COACH · {PAGE_LABEL[page].toUpperCase()}</span>
              <button type="button" className="coach-x" aria-label="Stäng tipset" onClick={() => setBubble(null)}>
                <X size={14} aria-hidden />
              </button>
            </div>
            <button type="button" className="coach-bubble-text" onClick={() => setOpen(true)}>
              {bubble.text}
            </button>
          </div>
        )}
        {bubble && !open && <span className="coach-tether" aria-hidden />}
        <button type="button" className="coach-avatar" aria-label="Öppna coachen" aria-expanded={open} onClick={() => setOpen(true)}>
          <Orb size={60} dot={!!fresh && !bubble} />
        </button>
      </div>
      {open && (
        <CoachSheet
          page={page}
          nudge={nudge}
          name={profile.name}
          stats={`VECKA ${week} · ${thisWeek}/${profile.sessionsPerWeek} PASS`}
          onClose={() => {
            setOpen(false)
            if (fresh) markSeen(fresh.id)
          }}
        />
      )}
    </>
  )
}

function CoachSheet({ page, nudge, name, stats, onClose }: { page: CoachPage; nudge: Nudge | null; name: string; stats: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const closeFn = useRef(onClose)
  closeFn.current = onClose
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFn.current()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const first = name.trim().split(/\s+/)[0]

  return (
    <div className="coach-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="coach-sheet" role="dialog" aria-modal="true" aria-label="Coach">
        <div className="coach-grab" aria-hidden />
        <header className="coach-head">
          <Orb size={52} />
          <div className="coach-head-text">
            <div className="coach-title">
              COACH
              <span className="coach-eq" aria-hidden>
                <span />
                <span />
                <span />
                <span />
                <span />
              </span>
            </div>
            <div className="coach-status">
              <span className="coach-pulse" aria-hidden />
              LOKALA TIPS · {PAGE_LABEL[page].toUpperCase()}
            </div>
          </div>
          <button ref={closeRef} type="button" className="coach-x coach-x--lg" aria-label="Minimera coachen" onClick={onClose}>
            <CaretDown size={22} aria-hidden />
          </button>
        </header>

        <div className="coach-body">
          <div className="coach-data">{stats}</div>
          {nudge ? (
            <>
              <p className="coach-msg">{nudge.text}</p>
              <p className="coach-basis">Bygger på: {nudge.basis}</p>
            </>
          ) : (
            <p className="coach-msg">Hej{first ? ` ${first}` : ''}! Jag håller koll på din träning och säger till när något är värt att veta.</p>
          )}
          <div className="coach-hud">
            <div className="coach-hud-head">
              <span>SNART</span>
              <span className="coach-hud-dim">MILSTOLPE 2</span>
            </div>
            <p>Chatten kopplas på i nästa version. Då kan du fråga om ditt pass, din vikt och hur du kommer vidare.</p>
          </div>
        </div>

        <form className="coach-form" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="coach-input" className="sr-only">
            Fråga coachen
          </label>
          <input id="coach-input" className="coach-input" type="text" placeholder="Chatten kommer snart" disabled />
          <button type="submit" className="coach-send" aria-label="Skicka" disabled>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
              <path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </form>
      </section>
    </div>
  )
}

/** Ett fel i coachen får aldrig ta ner resten av appen – då försvinner bara coachen */
class CoachBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error('[LEVEL] coach', error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function Coach() {
  const { enabled } = useCoachPrefs()
  if (!enabled) return null
  return (
    <CoachBoundary>
      <CoachDock />
    </CoachBoundary>
  )
}
