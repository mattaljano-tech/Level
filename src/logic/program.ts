import { EXERCISES } from '../data/exercises'
import { FINISHERS, PROGRAM } from '../data/program'
import type { Equipment, Exercise, Place, ProgramSession, Sex, Slot } from '../data/types'
import type { Profile } from '../db/db'
import { daysBetween, today } from './dates'

/** Kan övningen göras med användarens hemmautrustning? */
export function canDoAtHome(ex: Exercise, equipment: Equipment[]): boolean {
  return ex.home !== null && ex.home.every((e) => equipment.includes(e))
}

/** Vilken övning som gäller för en plats i programmet, gym eller hemma */
export function resolveSlot(slot: Slot, place: Place, equipment: Equipment[]): Exercise {
  if (place === 'gym') return EXERCISES[slot.exercise]
  for (const id of slot.home) {
    const ex = EXERCISES[id]
    if (ex && canDoAtHome(ex, equipment)) return ex
  }
  // Sista varianten kräver ingen utrustning, men säkra upp ändå
  return EXERCISES[slot.home[slot.home.length - 1]]
}

/** Byten under passet: likvärdiga alternativ som går att göra på platsen */
export function swapOptions(slot: Slot, place: Place, equipment: Equipment[]): Exercise[] {
  const ids = place === 'gym' ? [slot.exercise, ...slot.swaps] : slot.home
  const seen = new Set<string>()
  return ids
    .map((id) => EXERCISES[id])
    .filter((ex): ex is Exercise => !!ex && (place === 'gym' || canDoAtHome(ex, equipment)))
    .filter((ex) => (seen.has(ex.id) ? false : (seen.add(ex.id), true)))
}

export function resolveFinisher(place: Place, equipment: Equipment[]): Exercise {
  const ids = FINISHERS[place]
  for (const id of ids) {
    const ex = EXERCISES[id]
    if (place === 'gym' || canDoAtHome(ex, equipment)) return ex
  }
  return EXERCISES[ids[ids.length - 1]]
}

/** Nästa pass i rotationen A→B→C→D, oavsett veckodag */
export function nextSession(completedWorkouts: number): ProgramSession {
  return PROGRAM[completedWorkouts % PROGRAM.length]
}

/** "Dag X i programmet" och vecka, räknat från startdatum */
export function programPosition(startDate: string, now = today()) {
  const day = Math.max(1, daysBetween(startDate, now) + 1)
  return { day, week: Math.floor((day - 1) / 7) + 1 }
}

/** Deload var 6:e vecka */
export function isDeloadWeek(week: number) {
  return week % 6 === 0
}

export function repLabel(slot: Slot): string {
  const reps = slot.repMin === slot.repMax ? `${slot.repMin}` : `${slot.repMin}–${slot.repMax}`
  const suffix = slot.unit === 'reps/ben' ? '/ben' : slot.unit === 'reps/sida' ? '/sida' : ''
  return `${slot.sets}×${reps}${suffix}`
}

/** Var i programmet en övning används */
export function usageOf(exerciseId: string): { session: ProgramSession; slot: Slot; role: 'gym' | 'byte' | 'hemma' }[] {
  const out: { session: ProgramSession; slot: Slot; role: 'gym' | 'byte' | 'hemma' }[] = []
  for (const session of PROGRAM) {
    for (const slot of session.slots) {
      if (slot.exercise === exerciseId) out.push({ session, slot, role: 'gym' })
      else if (slot.home.includes(exerciseId)) out.push({ session, slot, role: 'hemma' })
      else if (slot.swaps.includes(exerciseId)) out.push({ session, slot, role: 'byte' })
    }
  }
  return out
}

/* ---------- Startvikter ---------- */

/**
 * Försiktiga förslag för någon som har tränat ett tag, som andel av kroppsvikten.
 * Hantlar anges per hand. Användaren justerar alltid själv.
 */
const START_RATIO: Record<string, { man: number; kvinna: number }> = {
  knaboj: { man: 0.75, kvinna: 0.5 },
  'rumansk-marklyft': { man: 0.7, kvinna: 0.5 },
  'bulgariska-utfall': { man: 0.12, kvinna: 0.08 },
  larcurl: { man: 0.3, kvinna: 0.2 },
  'pallof-press': { man: 0.12, kvinna: 0.08 },
  bankpress: { man: 0.65, kvinna: 0.35 },
  skivstangsrodd: { man: 0.55, kvinna: 0.35 },
  'hantelpress-axlar': { man: 0.15, kvinna: 0.08 },
  latsdrag: { man: 0.6, kvinna: 0.4 },
  facepulls: { man: 0.2, kvinna: 0.12 },
  marklyft: { man: 1.0, kvinna: 0.7 },
  'hip-thrust': { man: 0.9, kvinna: 0.8 },
  benpress: { man: 1.4, kvinna: 1.0 },
  'gaende-utfall': { man: 0.12, kvinna: 0.08 },
  'lutande-hantelpress': { man: 0.25, kvinna: 0.13 },
  kabelrodd: { man: 0.55, kvinna: 0.4 },
  sidolyft: { man: 0.08, kvinna: 0.05 },
}

export function roundTo(x: number, step: number) {
  return Math.max(step, Math.round(x / step) * step)
}

export function suggestedStartWeight(exerciseId: string, sex: Sex, bodyweightKg: number): number | null {
  const r = START_RATIO[exerciseId]
  const ex = EXERCISES[exerciseId]
  if (!r || !ex) return null
  const step = ex.load === 'hantlar' ? 1 : 2.5
  return roundTo(r[sex] * bodyweightKg, step)
}

/** Gymövningar i programmet som behöver en startvikt, i passordning */
export function weightedProgramExercises(): Exercise[] {
  const seen = new Set<string>()
  const out: Exercise[] = []
  for (const s of PROGRAM)
    for (const slot of s.slots) {
      const ex = EXERCISES[slot.exercise]
      if (ex && START_RATIO[ex.id] && !seen.has(ex.id)) {
        seen.add(ex.id)
        out.push(ex)
      }
    }
  return out
}

export function defaultProfileExtras(): Pick<Profile, 'stepUpperKg' | 'stepLowerKg' | 'restBaseSec' | 'restIsoSec'> {
  return { stepUpperKg: 2.5, stepLowerKg: 5, restBaseSec: 150, restIsoSec: 75 }
}
