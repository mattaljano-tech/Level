import { useSyncExternalStore } from 'react'
import { EXERCISES } from '../data/exercises'
import { PROGRAM } from '../data/program'
import type { Equipment, Place, ProgramSession } from '../data/types'
import { db } from '../db/db'
import { today } from '../logic/dates'
import { resolveSlot, swapOptions } from '../logic/program'
import { availableAt } from './context'

/*
 * Dagens plan – det du har valt via coachen innan passet startar:
 * kortpass, plats och övningsbyten. Gäller bara idag och tas över av passet när det startar.
 * Sparas i localStorage (en inställning för dagen, ingen träningsdata).
 */

export interface TodayPlan {
  date: string
  short?: boolean
  place?: Place
  /** Platsindex → övnings-id */
  swaps?: Record<number, string>
}

const KEY = 'level.todayPlan'
const listeners = new Set<() => void>()

function read(): TodayPlan | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as TodayPlan | null
    return p && p.date === today() ? p : null
  } catch {
    return null
  }
}

let state = read()

export function getPlan(): TodayPlan | null {
  if (state && state.date !== today()) state = null
  return state
}

export function patchPlan(patch: Partial<Omit<TodayPlan, 'date'>>) {
  state = { ...(getPlan() ?? {}), ...patch, date: today() }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* gäller ändå under sessionen */
  }
  listeners.forEach((l) => l())
}

export function clearPlan() {
  state = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* */
  }
  listeners.forEach((l) => l())
}

export function usePlan(): TodayPlan | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getPlan,
  )
}

/** Nästa pass i rotationen, räknat från antalet avslutade pass */
export async function upcomingSession(): Promise<ProgramSession> {
  const done = (await db.workouts.toArray()).filter((w) => w.endedAt).length
  return PROGRAM[done % PROGRAM.length]
}

/**
 * Vilken plats i passet en föreslagen övning kan ersätta.
 * Programmets egna byten först, sedan samma muskelgrupp. Platsen `prefer` provas först.
 */
export function slotFor(id: string, session: ProgramSession, place: Place, equipment: Equipment[], swaps: Record<number, string>, prefer = 0): number | null {
  const ex = EXERCISES[id]
  if (!ex || !availableAt(place, equipment)(ex)) return null
  const order = [...session.slots.keys()].sort((a, b) => (a === prefer ? -1 : b === prefer ? 1 : a - b))
  for (const i of order) {
    const slot = session.slots[i]
    const cur = swaps[i] ? EXERCISES[swaps[i]] : resolveSlot(slot, place, equipment)
    if (cur.id === id) continue
    if (swapOptions(slot, place, equipment).some((e) => e.id === id)) return i
  }
  for (const i of order) {
    const slot = session.slots[i]
    const cur = swaps[i] ? EXERCISES[swaps[i]] : resolveSlot(slot, place, equipment)
    if (cur.id !== id && cur.group === ex.group) return i
  }
  return null
}
