import type { Place, SessionId } from '../data/types'
import { db, type Daily } from '../db/db'
import { today } from './dates'

/** Tillstånd för pågående pass – sparas så att det överlever att appen stängs */
export interface ActiveState {
  workoutId: number
  current: number
  /** Byten under passet: platsindex → övnings-id */
  swaps: Record<number, string>
  rest: { endsAt: number; total: number } | null
  finisherDone: boolean
}

export const ACTIVE_KEY = 'active'

export async function startWorkout(sessionId: SessionId, place: Place, deload: boolean, daily: Daily | undefined): Promise<number> {
  const id = await db.workouts.add({
    date: today(),
    sessionId,
    place,
    startedAt: Date.now(),
    endedAt: null,
    deload,
    sleep: daily?.sleep ?? null,
    energy: daily?.energy ?? null,
  })
  const state: ActiveState = { workoutId: id as number, current: 0, swaps: {}, rest: null, finisherDone: false }
  await db.kv.put({ key: ACTIVE_KEY, value: state })
  return id as number
}

export async function patchActive(patch: Partial<ActiveState>) {
  const cur = (await db.kv.get(ACTIVE_KEY))?.value as ActiveState | undefined
  if (!cur) return
  await db.kv.put({ key: ACTIVE_KEY, value: { ...cur, ...patch } })
}

/** Avslutar passet. Ett pass utan loggade set tas bort i stället för att räknas. */
export async function finishWorkout(workoutId: number): Promise<'saved' | 'discarded'> {
  const sets = (await db.sets.toArray()).filter((s) => s.workoutId === workoutId)
  await db.kv.delete(ACTIVE_KEY)
  if (sets.length === 0) {
    await db.workouts.delete(workoutId)
    return 'discarded'
  }
  await db.workouts.update(workoutId, { endedAt: Date.now() })
  return 'saved'
}

export async function discardWorkout(workoutId: number) {
  const sets = (await db.sets.toArray()).filter((s) => s.workoutId === workoutId)
  await db.sets.bulkDelete(sets.map((s) => s.id!))
  await db.workouts.delete(workoutId)
  await db.kv.delete(ACTIVE_KEY)
}
