import { EXERCISES } from '../data/exercises'
import type { SetLog, Workout } from '../db/db'
import { sessionsFor } from './progression'

const kgText = (n: number) => (n % 1 ? n.toFixed(1).replace('.', ',') : String(n))

/**
 * Det personliga på klar-kortet: vad gick bättre än förra gången?
 * Tyngre vikt väger mer än fler lyft. Högst tre rader, i passets ordning.
 */
export function doneHighlights(workout: Workout, sets: SetLog[]): string[] {
  const mine = sets.filter((s) => s.workoutId === workout.id && !s.warmup)
  const earlier = sets.filter((s) => s.workoutId !== workout.id && s.doneAt < workout.startedAt)
  const order: string[] = []
  for (const s of [...mine].sort((a, b) => a.slotIndex - b.slotIndex || a.setIndex - b.setIndex)) {
    if (!order.includes(s.exerciseId)) order.push(s.exerciseId)
  }

  const out: string[] = []
  for (const id of order) {
    const now = mine.filter((s) => s.exerciseId === id)
    const prev = sessionsFor(id, earlier)[0]
    if (!prev || now.length === 0) continue
    const name = EXERCISES[id]?.name ?? id
    const kgNow = Math.max(...now.map((s) => s.kg))
    const kgPrev = Math.max(...prev.map((s) => s.kg))
    const repsNow = now.reduce((sum, s) => sum + s.reps, 0)
    const repsPrev = prev.reduce((sum, s) => sum + s.reps, 0)
    if (kgNow > kgPrev) out.push(`${name}: ${kgText(kgNow - kgPrev)} kg tyngre än förra gången`)
    else if (kgNow === kgPrev && repsNow > repsPrev) {
      const d = repsNow - repsPrev
      out.push(`${name}: ${d === 1 ? 'ett lyft' : `${d} lyft`} fler än förra gången`)
    }
    if (out.length === 3) break
  }
  return out
}
