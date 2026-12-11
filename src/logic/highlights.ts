import { EXERCISES } from '../data/exercises'
import type { SetLog, WeighIn, Workout } from '../db/db'
import { addDays, daysBetween, weekStart } from './dates'
import { rollingAverage } from './stats'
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

/* ---------- Veckosammanfattning ---------- */

export interface WeekSummary {
  /** Måndag förra veckan */
  weekStart: string
  sessions: number
  /** Förändring i 7-dagarssnitt under veckan, kg (negativt = ned) */
  weightDelta: number | null
  /** Största viktökningen i en övning jämfört med tidigare */
  lift: { name: string; kg: number } | null
}

/**
 * Förra veckan i en mening – visas måndag till onsdag.
 * Bara det som gick bra eller är neutralt; inga röda siffror för missade pass.
 */
export function weekSummary(opts: { now: string; startDate: string; workouts: Workout[]; sets: SetLog[]; weighins: WeighIn[] }): WeekSummary | null {
  const { now, startDate, workouts, sets, weighins } = opts
  const thisMonday = weekStart(now)
  const prev = addDays(thisMonday, -7)
  const prevEnd = addDays(thisMonday, -1)
  if (prevEnd < startDate) return null
  if (daysBetween(thisMonday, now) > 2) return null

  const sessions = workouts.filter((w) => w.endedAt && w.date >= prev && w.date <= prevEnd).length

  // Snitt i slutet av veckan mot snitt i slutet av veckan före
  const series = rollingAverage(weighins, addDays(prev, -1), prevEnd)
  const end = series.find((p) => p.date === prevEnd)?.avg ?? null
  const before = series.find((p) => p.date === addDays(prev, -1))?.avg ?? null
  const weighedInWeek = weighins.some((w) => w.date >= prev && w.date <= prevEnd)
  const weightDelta = weighedInWeek && end != null && before != null ? Math.round((end - before) * 10) / 10 : null

  let lift: WeekSummary['lift'] = null
  const work = sets.filter((s) => !s.warmup && s.kg > 0)
  const ids = [...new Set(work.filter((s) => s.date >= prev && s.date <= prevEnd).map((s) => s.exerciseId))]
  for (const id of ids) {
    const inWeek = Math.max(...work.filter((s) => s.exerciseId === id && s.date >= prev && s.date <= prevEnd).map((s) => s.kg))
    const earlier = work.filter((s) => s.exerciseId === id && s.date < prev).map((s) => s.kg)
    if (earlier.length === 0) continue
    const diff = inWeek - Math.max(...earlier)
    if (diff > 0 && (!lift || diff > lift.kg)) lift = { name: EXERCISES[id]?.name ?? id, kg: diff }
  }

  if (sessions === 0 && weightDelta == null && !lift) return null
  return { weekStart: prev, sessions, weightDelta, lift }
}
