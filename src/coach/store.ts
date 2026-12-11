import { useSyncExternalStore } from 'react'

/*
 * Coachens egna UI-inställningar. Ligger i localStorage (som tema och meny),
 * inte i IndexedDB – det är inställningar, ingen träningsdata.
 */

export interface CoachPrefs {
  /** Visa coachen i appen */
  enabled: boolean
  /** Bubblor som redan visats (id), senaste först */
  seen: string[]
  /** Adressen till coach-workern, t.ex. https://level-coach.namn.workers.dev */
  url: string
  /** Inbjudningskoden för den här enheten */
  code: string
  /** Användaren har godkänt att frågor skickas till AI-tjänsten */
  aiOn: boolean
  /** Läs alltid upp coachens svar (frågor som ställs med rösten läses alltid upp) */
  speak: boolean
}

const KEY = 'level.coach'
const DEFAULTS: CoachPrefs = { enabled: true, seen: [], url: '', code: '', aiOn: false, speak: false }

function load(): CoachPrefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const p = JSON.parse(raw) as Partial<CoachPrefs>
    const str = (v: unknown) => (typeof v === 'string' ? v : '')
    return {
      enabled: p.enabled !== false,
      seen: Array.isArray(p.seen) ? p.seen.filter((s) => typeof s === 'string').slice(0, 80) : [],
      url: str(p.url),
      code: str(p.code),
      aiOn: p.aiOn === true,
      speak: p.speak === true,
    }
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

export function setCoachAi(patch: Partial<Pick<CoachPrefs, 'url' | 'code' | 'aiOn' | 'speak'>>) {
  set({ ...state, ...patch })
}

export function getCoachPrefs(): CoachPrefs {
  return state
}

/** AI-chatten går att använda: adress, kod och godkännande finns */
export function aiReady(p: CoachPrefs): boolean {
  return p.aiOn && /^https:\/\/[^\s]+$/.test(p.url.trim()) && p.code.trim().length >= 4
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
