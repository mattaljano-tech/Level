import { EXERCISES } from '../data/exercises'
import type { Exercise, Place, ProgramSession, Slot } from '../data/types'
import { db, type Profile, type SetLog, type Workout } from '../db/db'
import { patchActive, type ActiveState } from './active'
import { resolveSlot } from './program'
import { computeTarget, sessionsFor, stepFor, type Overrides, type Target } from './progression'
import { bestBefore, e1rm, restFor, warmupSets, type PlannedSet } from './session'

/*
 * Gemensam logik för att träna direkt från startsidan:
 * vilka övningar som gäller, vad som är planerat och hur ett set loggas.
 */

export interface PlannedValues {
  kg: number
  reps: number
}

export interface TrainItem {
  index: number
  slot: Slot
  exercise: Exercise
  target: Target
  step: number
  warmups: PlannedSet[]
  planned: PlannedValues[]
  bodyweight: boolean
}

export const isBodyweight = (ex: Exercise) => ex.load === 'kroppsvikt' || ex.load === 'band' || ex.load === 'kondition'

function plannedReps(target: Target, slot: Slot, i: number) {
  if (target.kind === 'increase' || target.kind === 'reduce' || target.kind === 'first') return slot.repMin
  return target.lastReps[i] ?? slot.repMin
}

export function buildItems(opts: {
  session: ProgramSession
  place: Place
  profile: Profile
  history: SetLog[]
  overrides: Overrides
  swaps: Record<number, string>
  lowForm: boolean
  deload: boolean
}): TrainItem[] {
  const { session, place, profile, history, overrides, swaps, lowForm, deload } = opts
  return session.slots.map((raw, index) => {
    const slot = deload ? { ...raw, sets: Math.ceil(raw.sets / 2) } : raw
    const exercise = swaps[index] ? EXERCISES[swaps[index]] : resolveSlot(raw, place, profile.equipment)
    const target = computeTarget(exercise, raw, profile, sessionsFor(exercise.id, history), { lowForm, deload, override: overrides[exercise.id] })
    const bodyweight = isBodyweight(exercise)
    const kg = bodyweight ? 0 : (target.kg ?? target.lastKg ?? 0)
    return {
      index,
      slot,
      exercise,
      target,
      step: stepFor(exercise, profile),
      warmups: warmupSets(exercise, target.kg, profile),
      planned: Array.from({ length: slot.sets }, (_, i) => ({ kg, reps: plannedReps(target, raw, i) })),
      bodyweight,
    }
  })
}

export interface PbResult {
  exerciseId: string
  kg: number
  reps: number
  from: number
  to: number
}

/** Loggar ett arbetsset. Returnerar personbästa om setet var ett. */
export async function logSet(opts: {
  workout: Workout
  item: TrainItem
  setIndex: number
  values: PlannedValues
  allSets: SetLog[]
  profile: Profile
  startRest: boolean
}): Promise<PbResult | null> {
  const { workout, item, setIndex, values, allSets, profile, startRest } = opts
  await db.sets.add({
    workoutId: workout.id!,
    exerciseId: item.exercise.id,
    slotIndex: item.index,
    setIndex,
    date: workout.date,
    kg: values.kg,
    reps: values.reps,
    rir: null,
    warmup: false,
    doneAt: Date.now(),
  })
  if (startRest) {
    const rest = restFor(item.exercise, profile)
    if (rest > 0) await patchActive({ rest: { endsAt: Date.now() + rest * 1000, total: rest } })
  }
  if (item.bodyweight) return null
  const prior = bestBefore(item.exercise.id, allSets.filter((s) => s.workoutId !== workout.id), workout.id!)
  const todayBest = allSets
    .filter((s) => s.workoutId === workout.id && s.exerciseId === item.exercise.id && !s.warmup)
    .reduce((b, s) => Math.max(b, e1rm(s.kg, s.reps)), 0)
  const val = e1rm(values.kg, values.reps)
  if (prior > 0 && val > Math.max(prior, todayBest) + 0.01) {
    return { exerciseId: item.exercise.id, kg: values.kg, reps: values.reps, from: Math.max(prior, todayBest), to: val }
  }
  return null
}

/** När övningen sveps bort: set som inte bockats av loggas som planerat */
export async function completeItem(opts: { workout: Workout; item: TrainItem; mine: SetLog[]; allSets: SetLog[]; profile: Profile; state: ActiveState }) {
  const { workout, item, mine, allSets, profile, state } = opts
  let pb: PbResult | null = null
  for (let i = 0; i < item.slot.sets; i++) {
    if (mine.some((s) => s.slotIndex === item.index && s.setIndex === i && !s.warmup)) continue
    const r = await logSet({ workout, item, setIndex: i, values: item.planned[i], allSets, profile, startRest: false })
    pb = r ?? pb
  }
  await patchActive({ current: Math.max(state.current, item.index + 1), rest: null })
  return pb
}
