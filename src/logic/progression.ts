import type { Exercise, Slot } from '../data/types'
import type { Daily, Profile, SetLog } from '../db/db'
import { roundTo } from './program'

/*
 * Dubbel progression:
 * - Alla set når toppen av repintervallet → öka nästa gång (+2,5 kg överkropp / +5 kg underkropp eller nästa hantelsteg).
 * - Under botten av intervallet två pass i rad → föreslå −10 %.
 * - Låg dagsform → håll vikten i stället för att öka.
 * - Deload → samma vikt, halva antalet set.
 * - Återstart: övningen inte gjord på 14+ dagar → −10 %, 28+ dagar → −20 % och ett set mindre.
 * - Kroppsvikt: alla set i toppen två pass i rad → föreslå nästa steg i stegen.
 */

export type TargetKind = 'first' | 'increase' | 'hold' | 'reduce' | 'lowform' | 'deload' | 'bodyweight' | 'manual' | 'restart' | 'levelup'

/** Vikt som användaren har satt själv. Gäller tills ett nyare pass med övningen loggats. */
export interface WeightOverride {
  kg: number
  at: number
}

export type Overrides = Record<string, WeightOverride>

export interface Target {
  kind: TargetKind
  kg: number | null
  lastKg: number | null
  lastReps: number[]
  /** Reps kvar (summerat över seten) tills alla set når toppen */
  repsToIncrease: number | null
  message: string
  /** Nästa steg i stegen när kind = 'levelup' */
  harder?: string
}

/** Dagar sedan övningen senast gjordes */
export function daysSince(history: SetLog[][], now = Date.now()): number | null {
  const last = history[0]
  if (!last) return null
  return (now - Math.max(...last.map((s) => s.doneAt))) / 86_400_000
}

/** Andel att ta ned vikten med efter ett uppehåll, eller null om inget uppehåll */
export function restartFactor(days: number | null): number | null {
  if (days == null) return null
  if (days >= 28) return 0.8
  if (days >= 14) return 0.9
  return null
}

/** Arbetsset (inte uppvärmning) per pass, nyast först */
export function sessionsFor(exerciseId: string, sets: SetLog[]): SetLog[][] {
  const byWorkout = new Map<number, SetLog[]>()
  for (const s of sets) {
    if (s.exerciseId !== exerciseId || s.warmup) continue
    const arr = byWorkout.get(s.workoutId) ?? []
    arr.push(s)
    byWorkout.set(s.workoutId, arr)
  }
  return [...byWorkout.values()]
    .map((arr) => arr.sort((a, b) => a.setIndex - b.setIndex))
    .sort((a, b) => b[0].doneAt - a[0].doneAt)
}

export function isLowForm(daily: Daily | undefined): boolean {
  if (!daily || daily.sleep == null || daily.energy == null) return false
  return daily.sleep <= 2 || daily.energy <= 2 || daily.sleep + daily.energy <= 5
}

export function stepFor(ex: Exercise, profile: Profile): number {
  if (ex.load === 'hantlar') return profile.dumbbells?.step ?? 2
  if (ex.load === 'kettlebell') return 4
  return ex.region === 'under' ? profile.stepLowerKg : profile.stepUpperKg
}

const kgText = (n: number) => (n % 1 ? n.toFixed(1).replace('.', ',') : String(n))

export function computeTarget(ex: Exercise, slot: Slot, profile: Profile, history: SetLog[][], opts: { lowForm: boolean; deload: boolean; override?: WeightOverride }): Target {
  const last = history[0]
  const lastKg = last ? Math.max(...last.map((s) => s.kg)) : null
  const lastReps = last ? last.map((s) => s.reps) : []
  const bodyweight = ex.load === 'kroppsvikt' || ex.load === 'band' || ex.load === 'kondition'

  const o = opts.override
  if (o && !bodyweight && (!last || o.at > last[last.length - 1].doneAt)) {
    return {
      kind: 'manual',
      kg: o.kg,
      lastKg,
      lastReps,
      repsToIncrease: null,
      message: 'Du har satt vikten själv. Appen räknar vidare från det du lyfter.',
    }
  }

  if (!last) {
    const start = profile.startWeights?.[ex.id] ?? null
    return {
      kind: 'first',
      kg: bodyweight ? null : start,
      lastKg: null,
      lastReps: [],
      repsToIncrease: null,
      message: start && !bodyweight ? 'Första passet – sista lyftet i varje set ska kännas tungt men gå att göra med bra teknik.' : 'Första gången – hitta en vikt där sista lyftet är tungt men går att göra med bra teknik.',
    }
  }

  // Uppehåll: börja lättare och bygg upp igen
  const factor = restartFactor(daysSince(history))
  if (factor) {
    const weeks = Math.floor(daysSince(history)! / 7)
    const kg = bodyweight || lastKg == null ? null : roundTo(lastKg * factor, ex.load === 'hantlar' ? 1 : 2.5)
    return {
      kind: 'restart',
      kg,
      lastKg,
      lastReps,
      repsToIncrease: null,
      message: bodyweight
        ? `Första gången på ${weeks} veckor – ett set mindre och 2–3 lyft i reserv. Kroppen kommer ihåg snabbt.`
        : `Första gången på ${weeks} veckor – ${factor === 0.8 ? '20' : '10'} % lättare och ett set mindre. Du är tillbaka på din gamla vikt inom några pass.`,
    }
  }

  const repsToIncrease =
    last.length >= slot.sets ? last.slice(0, slot.sets).reduce((sum, s) => sum + Math.max(0, slot.repMax - s.reps), 0) : null
  const allTop = repsToIncrease === 0
  const missedBottom = (h: SetLog[] | undefined) => !!h && h.some((s) => s.reps < slot.repMin)

  if (opts.deload) {
    return { kind: 'deload', kg: lastKg, lastKg, lastReps, repsToIncrease, message: 'Återhämtningsvecka – samma vikt, halva seten. Kroppen hinner återhämta sig.' }
  }

  if (bodyweight) {
    const prevTop = !!history[1] && history[1].length >= slot.sets && history[1].slice(0, slot.sets).every((s) => s.reps >= slot.repMax)
    if (allTop && prevTop && ex.harder) {
      return {
        kind: 'levelup',
        kg: null,
        lastKg,
        lastReps,
        repsToIncrease,
        harder: ex.harder,
        message: 'Alla set i toppen två pass i rad – dags för nästa steg.',
      }
    }
    return {
      kind: 'bodyweight',
      kg: null,
      lastKg,
      lastReps,
      repsToIncrease,
      message: allTop ? 'Alla set i toppen – gör övningen svårare eller långsammare.' : `Sikta på ett lyft mer än förra gången.`,
    }
  }

  if (allTop) {
    const step = stepFor(ex, profile)
    if (opts.lowForm) return { kind: 'lowform', kg: lastKg, lastKg, lastReps, repsToIncrease, message: 'Låg dagsform – håll vikten idag. Ökningen väntar till nästa pass.' }
    return { kind: 'increase', kg: lastKg! + step, lastKg, lastReps, repsToIncrease, message: `Alla set i toppen förra gången – öka ${kgText(step)} kg.` }
  }

  if (missedBottom(history[0]) && missedBottom(history[1])) {
    const step = ex.load === 'hantlar' ? 1 : 2.5
    const kg = roundTo(lastKg! * 0.9, step)
    return { kind: 'reduce', kg, lastKg, lastReps, repsToIncrease, message: 'Två tunga pass i rad. Ta ned 10 % och bygg upp igen – det går fort.' }
  }

  const message =
    repsToIncrease === 1
      ? 'Ett lyft till, så ökar vikten.'
      : repsToIncrease != null && repsToIncrease <= 4
        ? `${repsToIncrease} lyft till, så ökar vikten.`
        : 'Samma vikt – sikta på ett lyft mer i något set.'
  return { kind: 'hold', kg: lastKg, lastKg, lastReps, repsToIncrease, message }
}

export function proteinRange(goalWeightKg: number): [number, number] {
  return [roundTo(goalWeightKg * 1.6, 5), roundTo(goalWeightKg * 2.0, 5)]
}
