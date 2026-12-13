import { EXERCISES } from '../data/exercises'
import { FINISHERS, FOCUS_SLOTS, FULLBODY_PROGRAM, PROGRAM, SESSION_BY_ID, SPLIT_PROGRAM } from '../data/program'
import type { Equipment, Exercise, Focus, Place, ProgramSession, Sex, Slot } from '../data/types'
import type { Profile } from '../db/db'
import { daysBetween, today } from './dates'

/** Kan övningen göras med användarens hemmautrustning? */
export function canDoAtHome(ex: Exercise, equipment: Equipment[]): boolean {
  return ex.home !== null && ex.home.every((e) => equipment.includes(e))
}

/* ---------- Programmet som gäller för profilen ---------- */

/** Valda steg i progressionsstegarna (övnings-id → variant). Sätts av configureProgram. */
let variants: Record<string, string> = {}
let configured = ''

function withFocus(session: ProgramSession, focus: Focus | undefined, pairIndex: number | null): ProgramSession {
  if (!focus || focus === 'helhet') return session
  const def = FOCUS_SLOTS[focus]
  const plus = (sl: Slot) => (def.plusSet?.includes(sl.exercise) ? { ...sl, sets: sl.sets + 1 } : sl)
  const pair = pairIndex != null ? def.add[pairIndex] : def.add.find(([id]) => id === session.id)
  return { ...session, slots: [...session.slots.map(plus), ...(pair ? pair[1] : [])] }
}

/**
 * Bygger om programmet efter profilen: helkropp vid 2 pass/vecka, annars A–D, med fokusval.
 * Anropas när profilen laddas. Allt annat (startsidan, passet, coachen) läser PROGRAM/SESSION_BY_ID.
 */
export function configureProgram(p: { sessionsPerWeek: number; focus?: Focus; variants?: Record<string, string> }) {
  variants = p.variants ?? {}
  const key = `${p.sessionsPerWeek}|${p.focus ?? 'helhet'}`
  if (key === configured) return
  configured = key
  const split = SPLIT_PROGRAM.map((s) => withFocus(s, p.focus, null))
  const full = FULLBODY_PROGRAM.map((s, i) => withFocus(s, p.focus, i))
  for (const s of [...split, ...full]) SESSION_BY_ID[s.id] = s
  PROGRAM.splice(0, PROGRAM.length, ...(p.sessionsPerWeek === 2 ? full : split))
}

/** Följer valda steg i stegen så länge varianten går att göra på platsen */
function applyVariant(ex: Exercise, place: Place, equipment: Equipment[]): Exercise {
  const seen = new Set<string>([ex.id])
  let cur = ex
  for (let next = variants[cur.id]; next && !seen.has(next); next = variants[cur.id]) {
    const n = EXERCISES[next]
    if (!n || (place === 'hemma' && !canDoAtHome(n, equipment))) break
    seen.add(next)
    cur = n
  }
  return cur
}

/** Spara ett nytt steg: från en övning till en svårare/lättare variant. Tar bort ett omvänt val. */
export function nextVariants(current: Record<string, string> | undefined, from: string, to: string): Record<string, string> {
  const v = { ...(current ?? {}) }
  // Tillbaka ett steg: ta bort valet som ledde hit i stället för att skapa en slinga
  if (v[to] === from) delete v[to]
  else v[from] = to
  return v
}

/** Vilken övning som gäller för en plats i programmet, gym eller hemma */
export function resolveSlot(slot: Slot, place: Place, equipment: Equipment[]): Exercise {
  if (place === 'gym') return applyVariant(EXERCISES[slot.exercise], place, equipment)
  for (const id of slot.home) {
    const ex = EXERCISES[id]
    if (ex && canDoAtHome(ex, equipment)) return applyVariant(ex, place, equipment)
  }
  // Sista varianten kräver ingen utrustning, men säkra upp ändå
  return EXERCISES[slot.home[slot.home.length - 1]]
}

/** Går platsen att göra här? Fokusövningar hemma kan sakna variant för utrustningen. */
export function slotAvailable(slot: Slot, place: Place, equipment: Equipment[]): boolean {
  if (place === 'gym') return true
  return slot.home.some((id) => EXERCISES[id] && canDoAtHome(EXERCISES[id], equipment))
}

/**
 * Platserna som gäller i dag. Fokusövningar ligger sist och hoppas över i kortpass
 * eller när de inte går att göra hemma – index för övriga platser ändras aldrig.
 */
export function activeSlots(session: ProgramSession, place: Place, equipment: Equipment[], short: boolean): Slot[] {
  return session.slots.filter((sl) => !sl.optional || (!short && slotAvailable(sl, place, equipment)))
}

/** Byten under passet: likvärdiga alternativ som går att göra på platsen, plus stegen lättare/svårare */
export function swapOptions(slot: Slot, place: Place, equipment: Equipment[]): Exercise[] {
  const base = place === 'gym' ? [slot.exercise, ...slot.swaps] : slot.home
  const ids = base.flatMap((id) => [id, EXERCISES[id]?.easier, EXERCISES[id]?.harder, variants[id]].filter((x): x is string => !!x))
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

/** Inkörning: de två första veckorna i programmet – ett set mindre och mer marginal */
export function isIntroWeek(week: number) {
  return week <= 2
}

/**
 * Antal set i dag. Ordning: återhämtningsvecka halverar, inkörning och återstart tar bort ett set
 * (minst två), kortpass ger högst två.
 */
export function adjustSets(slot: Slot, o: { deload: boolean; intro: boolean; restart: boolean; short: boolean }): Slot {
  let sets = o.deload ? Math.ceil(slot.sets / 2) : slot.sets
  if (!o.deload && (o.intro || o.restart)) sets = Math.max(2, sets - 1)
  if (o.short) sets = Math.min(sets, 2)
  return { ...slot, sets }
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
      const ladder = [slot.exercise, ...slot.home].some((id) => EXERCISES[id]?.easier === exerciseId || EXERCISES[id]?.harder === exerciseId)
      if (ladder && slot.exercise !== exerciseId && !slot.home.includes(exerciseId) && !slot.swaps.includes(exerciseId)) {
        out.push({ session, slot, role: 'byte' })
        continue
      }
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
  hantelcurl: { man: 0.1, kvinna: 0.06 },
  'lutande-hantelcurl': { man: 0.08, kvinna: 0.05 },
  tricepsextension: { man: 0.08, kvinna: 0.05 },
  'brostodd-hantelrodd': { man: 0.2, kvinna: 0.12 },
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
