import { useSyncExternalStore } from 'react'

/*
 * Coachens egna UI-inställningar. Ligger i localStorage (som tema och meny),
 * inte i IndexedDB – det är inställningar, ingen träningsdata.
 */

interface CoachPrefs {
  /** Visa coachen i appen */
  enabled: boolean
  /** Bubblor som redan visats (id), senaste först */
  seen: string[]
}

const KEY = 'level.coach'
const DEFAULTS: CoachPrefs = { enabled: true, seen: [] }

function load(): CoachPrefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const p = JSON.parse(raw) as Partial<CoachPrefs>
    return { enabled: p.enabled !== false, seen: Array.isArray(p.seen) ? p.seen.filter((s) => typeof s === 'string').slice(0, 80) : [] }
  } catch {
    return DEFAULTS
  }
}

let state = load()
const listeners = new Set<() => void>()

function set(next: CoachPrefs) {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* privat läge – gäller ändå under sessionen */
  }
  listeners.forEach((l) => l())
}

export function setCoachEnabled(enabled: boolean) {
  set({ ...state, enabled })
}

export function markSeen(id: string) {
  if (state.seen.includes(id)) return
  set({ ...state, seen: [id, ...state.seen].slice(0, 80) })
}

export function useCoachPrefs(): CoachPrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}
