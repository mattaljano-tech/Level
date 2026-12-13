import { EXERCISES } from '../data/exercises'
import type { Exercise, Place, ProgramSession, Slot } from '../data/types'
import { db, type Profile, type SetLog, type Workout } from '../db/db'
import { patchActive, type ActiveState } from './active'
import { activeSlots, adjustSets, isIntroWeek, programPosition, resolveSlot } from './program'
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
  /** Inkörningsveckorna: mer marginal i alla set */
  intro: boolean
}

export const isBodyweight = (ex: Exercise) => ex.load === 'kroppsvikt' || ex.load === 'band' || ex.load === 'kondition'

/**
 * Målet per set – det som loggas när man trycker på setet.
 * - Ny vikt (första gången, ökning, sänkning, egen vikt): botten av intervallet.
 * - Samma vikt: förra gångens lyft, plus ett lyft i det första set som inte nådde toppen.
 *   Annars skulle ett tryck alltid logga samma siffra och vikten aldrig öka.
 * - Låg dagsform och återhämtningsvecka: samma som förra gången, ingen press uppåt.
 */
function plannedRepsFor(target: Target, slot: Slot, sets: number): number[] {
  const fresh = target.kind === 'increase' || target.kind === 'reduce' || target.kind === 'first' || target.kind === 'manual' || target.kind === 'restart'
  const reps = Array.from({ length: sets }, (_, i) => (fresh ? slot.repMin : Math.max(slot.repMin, Math.min(slot.repMax, target.lastReps[i] ?? slot.repMin))))
  if (fresh || target.kind === 'lowform' || target.kind === 'deload') return reps
  const i = reps.findIndex((r) => r < slot.repMax)
  if (i >= 0) reps[i] += 1
  return reps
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
  /** Kortpass när tiden är knapp: högst två set per övning */
  short?: boolean
  /** Passets datum (för inkörningsveckorna). Standard: i dag. */
  date?: string
}): TrainItem[] {
  const { session, place, profile, history, overrides, swaps, lowForm, deload, short = false } = opts
  const intro = isIntroWeek(programPosition(profile.startDate, opts.date).week)
  return activeSlots(session, place, profile.equipment, short).map((raw, index) => {
    const exercise = swaps[index] ? EXERCISES[swaps[index]] : resolveSlot(raw, place, profile.equipment)
    const target = computeTarget(exercise, raw, profile, sessionsFor(exercise.id, history), { lowForm, deload, override: overrides[exercise.id] })
    const slot = adjustSets(raw, { deload, intro, restart: target.kind === 'restart', short })
    const bodyweight = isBodyweight(exercise)
    const kg = bodyweight ? 0 : (target.kg ?? target.lastKg ?? 0)
    const reps = plannedRepsFor(target, raw, slot.sets)
    return {
      index,
      slot,
      exercise,
      target,
      step: stepFor(exercise, profile),
      warmups: warmupSets(exercise, target.kg, profile),
      planned: reps.map((r) => ({ kg, reps: r })),
      bodyweight,
      intro,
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

/** Set som inte bockats av loggas som planerat – bara när användaren säger att de blev gjorda */
export async function logMissing(opts: { workout: Workout; item: TrainItem; mine: SetLog[]; allSets: SetLog[]; profile: Profile }) {
  const { workout, item, mine, allSets, profile } = opts
  let pb: PbResult | null = null
  for (let i = 0; i < item.slot.sets; i++) {
    if (mine.some((s) => s.slotIndex === item.index && s.setIndex === i && !s.warmup)) continue
    const r = await logSet({ workout, item, setIndex: i, values: item.planned[i], allSets, profile, startRest: false })
    pb = r ?? pb
  }
  return pb
}

/**
 * Övningen är klar: gå vidare till nästa.
 * fill = true loggar set som inte bockats av. Hoppade man över dem loggas ingenting,
 * så att statistik och personbästa bara bygger på det man faktiskt gjorde.
 */
export async function completeItem(opts: { workout: Workout; item: TrainItem; mine: SetLog[]; allSets: SetLog[]; profile: Profile; state: ActiveState; fill: boolean }) {
  const { state, item, fill } = opts
  const pb = fill ? await logMissing(opts) : null
  await patchActive({ current: Math.max(state.current, item.index + 1), rest: null })
  return pb
}
