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
  /** Paus: när pausen började, och total pausad tid hittills */
  pausedAt?: number | null
  pausedMs?: number
}

/** Tränad tid i ms – pausad tid räknas inte */
export function elapsedMs(startedAt: number, state: Pick<ActiveState, 'pausedAt' | 'pausedMs'> | undefined, now = Date.now()) {
  const paused = (state?.pausedMs ?? 0) + (state?.pausedAt ? now - state.pausedAt : 0)
  return Math.max(0, now - startedAt - paused)
}

export async function pauseWorkout() {
  await patchActive({ pausedAt: Date.now(), rest: null })
}

export async function resumeWorkout() {
  const cur = (await db.kv.get(ACTIVE_KEY))?.value as ActiveState | undefined
  if (!cur?.pausedAt) return
  await patchActive({ pausedAt: null, pausedMs: (cur.pausedMs ?? 0) + (Date.now() - cur.pausedAt) })
}

export const ACTIVE_KEY = 'active'

export async function startWorkout(sessionId: SessionId, place: Place, deload: boolean, daily: Daily | undefined, short = false): Promise<number> {
  const id = await db.workouts.add({
    date: today(),
    sessionId,
    place,
    startedAt: Date.now(),
    endedAt: null,
    deload,
    sleep: daily?.sleep ?? null,
    energy: daily?.energy ?? null,
    ...(short ? { short: true } : {}),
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
  const state = (await db.kv.get(ACTIVE_KEY))?.value as ActiveState | undefined
  const now = Date.now()
  const pausedMs = (state?.pausedMs ?? 0) + (state?.pausedAt ? now - state.pausedAt : 0)
  await db.kv.delete(ACTIVE_KEY)
  if (sets.length === 0) {
    await db.workouts.delete(workoutId)
    return 'discarded'
  }
  await db.workouts.update(workoutId, { endedAt: now, pausedMs })
  return 'saved'
}

export async function discardWorkout(workoutId: number) {
  const sets = (await db.sets.toArray()).filter((s) => s.workoutId === workoutId)
  await db.sets.bulkDelete(sets.map((s) => s.id!))
  await db.workouts.delete(workoutId)
  await db.kv.delete(ACTIVE_KEY)
}
