import { EXERCISES } from '../data/exercises'
import type { Exercise } from '../data/types'
import type { Profile, SetLog, Workout } from '../db/db'
import { roundTo } from './program'

/** Uppskattat 1RM enligt Epley */
export function e1rm(kg: number, reps: number): number {
  if (reps <= 0 || kg <= 0) return 0
  return reps === 1 ? kg : kg * (1 + reps / 30)
}

export interface PlannedSet {
  kg: number
  reps: number
}

/**
 * Uppvärmningsset uträknade från arbetsvikten (40/60/80 %).
 * Bara för basövningar med fri vikt eller maskin, och bara när vikten är värd att värma upp mot.
 */
export function warmupSets(ex: Exercise, workKg: number | null, profile: Profile): PlannedSet[] {
  if (!workKg || ex.kind !== 'bas') return []
  if (ex.load === 'skivstang') {
    if (workKg < 40) return []
    const out = [
      { pct: 0.4, reps: 8 },
      { pct: 0.6, reps: 5 },
      { pct: 0.8, reps: 3 },
    ].map(({ pct, reps }) => ({ kg: Math.max(20, roundTo(workKg * pct, 2.5)), reps }))
    return dedupe(out, workKg)
  }
  if (ex.load === 'hantlar') {
    if (workKg < 10) return []
    const step = profile.dumbbells?.step ?? 2
    return dedupe(
      [
        { kg: roundTo(workKg * 0.5, step), reps: 8 },
        { kg: roundTo(workKg * 0.75, step), reps: 4 },
      ],
      workKg,
    )
  }
  if (ex.load === 'maskin' || ex.load === 'kabel') {
    if (workKg < 30) return []
    return dedupe(
      [
        { kg: roundTo(workKg * 0.5, 5), reps: 8 },
        { kg: roundTo(workKg * 0.75, 5), reps: 4 },
      ],
      workKg,
    )
  }
  return []
}

function dedupe(sets: PlannedSet[], workKg: number) {
  const out: PlannedSet[] = []
  for (const s of sets) if (s.kg < workKg && !out.some((o) => o.kg === s.kg)) out.push(s)
  return out
}

/** Vilotid i sekunder efter ett arbetsset */
export function restFor(ex: Exercise, profile: Profile): number {
  if (ex.kind === 'kondition' || ex.kind === 'rorlighet') return 0
  return ex.kind === 'isolering' ? profile.restIsoSec : profile.restBaseSec
}

/** Bästa uppskattade 1RM för en övning i pass som avslutats före ett visst pass */
export function bestBefore(exerciseId: string, sets: SetLog[], workoutId: number): number {
  let best = 0
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || s.warmup || s.workoutId === workoutId) continue
    best = Math.max(best, e1rm(s.kg, s.reps))
  }
  return best
}

export interface PB {
  exerciseId: string
  kg: number
  reps: number
  e1rm: number
}

export interface Summary {
  minutes: number
  volume: number
  workSets: number
  exercises: number
  pbs: PB[]
}

export function summarize(workout: Workout, allSets: SetLog[]): Summary {
  const mine = allSets.filter((s) => s.workoutId === workout.id && !s.warmup)
  const end = workout.endedAt ?? Date.now()
  const pbs: PB[] = []
  for (const exId of new Set(mine.map((s) => s.exerciseId))) {
    const ex = EXERCISES[exId]
    if (!ex || ex.load === 'kroppsvikt' || ex.load === 'band') continue
    const prior = bestBefore(exId, allSets.filter((s) => s.doneAt < workout.startedAt), workout.id!)
    if (prior === 0) continue // första gången är inget personbästa, bara en startpunkt
    const top = mine
      .filter((s) => s.exerciseId === exId)
      .reduce<SetLog | null>((b, s) => (!b || e1rm(s.kg, s.reps) > e1rm(b.kg, b.reps) ? s : b), null)
    if (top && e1rm(top.kg, top.reps) > prior + 0.01) pbs.push({ exerciseId: exId, kg: top.kg, reps: top.reps, e1rm: e1rm(top.kg, top.reps) })
  }
  return {
    minutes: Math.max(1, Math.round((end - workout.startedAt - (workout.pausedMs ?? 0)) / 60000)),
    volume: mine.reduce((v, s) => v + s.kg * s.reps, 0),
    workSets: mine.length,
    exercises: new Set(mine.map((s) => s.exerciseId)).size,
    pbs,
  }
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
