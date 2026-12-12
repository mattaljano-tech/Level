import { EXERCISES } from '../data/exercises'
import type { Daily, Profile, SetLog, Waist, WeighIn, Workout } from '../db/db'
import { addDays, daysBetween, parseDate, today, weekStart } from '../logic/dates'
import { doneHighlights } from '../logic/highlights'
import { isDeloadWeek, nextSession, programPosition, resolveSlot } from '../logic/program'
import { computeTarget, isLowForm, sessionsFor } from '../logic/progression'
import { rollingAverage, tooFastTwoWeeks, weeklyRate } from '../logic/stats'

/*
 * Pratbubblor – bara regler, ingen AI.
 * Allt räknas med appens egen logik, så coachen kan aldrig hitta på en siffra.
 * Texterna får aldrig skuldbelägga: missade pass nämns inte som misslyckanden.
 */

export type CoachPage = 'hem' | 'kropp' | 'pass' | 'ovningar' | 'analys' | 'installningar'

export interface Nudge {
  /** Unik per regel och dag – styr att samma bubbla inte visas igen */
  id: string
  text: string
  /** Kort rad om vad bubblan bygger på, visas i chatten */
  basis: string
  /** Svarsknappar direkt i bubblan */
  chips?: string[]
  /** Bubblan stängs fort (bekräftelser) */
  brief?: boolean
  /** Första knappen är huvudvalet (orange). Av för frågor utan rätt svar. */
  primary?: boolean
}

export interface CoachData {
  profile: Profile
  workouts: Workout[]
  sets: SetLog[]
  weighins: WeighIn[]
  waist: Waist[]
  daily: Daily | undefined
  activeWorkoutId: number | null
  /** Hur passen kändes, per pass-id */
  feel?: Record<number, string>
}

const kg = (n: number) => (n % 1 ? n.toFixed(1).replace('.', ',') : String(n))

function lastWorkoutDate(workouts: Workout[]): string | null {
  const done = workouts.filter((w) => w.endedAt).map((w) => w.date)
  return done.length ? done.sort().at(-1)! : null
}

function hem(d: CoachData, now: string): Nudge | null {
  const done = d.workouts.filter((w) => w.endedAt)

  // Nyss avslutat pass idag: lyft fram det som gick bättre
  const endedToday = done.filter((w) => w.date === now).sort((a, b) => b.endedAt! - a.endedAt!)[0]
  if (endedToday) {
    const hl = doneHighlights(endedToday, d.sets)[0]
    const asked = endedToday.id != null && d.feel?.[endedToday.id]
    return {
      id: `hem-klart-${now}`,
      text: `Snyggt jobbat!${hl ? ` ${hl}.` : ''}${asked ? '' : ' Hur gick det?'}`,
      basis: 'Dagens pass jämfört med förra gången',
      chips: asked ? undefined : ['Lätt', 'Lagom', 'Tungt', 'Något gjorde ont'],
      primary: false,
    }
  }

  // Efter ett uppehåll: erbjud ett lättare pass
  const last = lastWorkoutDate(d.workouts)
  if (last && daysBetween(last, now) >= 10 && d.daily?.sleep == null) {
    return {
      id: `hem-comeback-${now}`,
      text: 'Kul att se dig igen! Ska vi köra lite lättare idag och komma in i det?',
      basis: `Senaste passet ${last}`,
      chips: ['Ja, lättare', 'Kör som vanligt'],
    }
  }

  // Gjorde något ont förra passet: fråga hur det känns innan nästa
  const lastDone = [...done].sort((a, b) => b.endedAt! - a.endedAt!)[0]
  if (lastDone?.id != null && d.feel?.[lastDone.id] === 'ont' && d.daily?.sleep == null) {
    return {
      id: `hem-ont-${now}`,
      text: 'Förra passet gjorde något ont. Hur känns det idag?',
      basis: 'Ditt svar efter förra passet',
      chips: ['Bra nu', 'Fortfarande ont'],
    }
  }

  // Före dagens pass: fråga hur läget är, om dagsformen inte redan är satt
  if (d.daily?.sleep == null && d.activeWorkoutId == null) {
    const first = d.profile.name.trim().split(/\s+/)[0]
    return {
      id: `hem-laget-${now}`,
      text: `Läget idag${first ? `, ${first}` : ''}?`,
      basis: 'Dagsform före passet',
      chips: ['Pigg', 'Lite trött', 'Ont om tid', 'Ont någonstans'],
    }
  }

  if (isLowForm(d.daily)) {
    return {
      id: `hem-lagform-${now}`,
      text: 'Låg dagsform idag. Appen håller vikterna – ett kortpass räknas också.',
      basis: 'Dagsform: sömn och energi',
    }
  }

  const { week } = programPosition(d.profile.startDate, now)
  if (isDeloadWeek(week)) {
    return {
      id: `hem-deload-${weekStart(now)}`,
      text: 'Återhämtningsvecka: samma vikter, halva seten. Det är nu kroppen bygger upp sig.',
      basis: `Vecka ${week} i programmet`,
    }
  }

  const ws = weekStart(now)
  const thisWeek = done.filter((w) => w.date >= ws).length
  const goal = d.profile.sessionsPerWeek
  const dow = (parseDate(now).getDay() + 6) % 7 // 0 = måndag

  if (thisWeek >= goal) {
    return { id: `hem-mal-${ws}`, text: 'Veckomålet är nått. Resten av veckan är bonus.', basis: `${thisWeek} av ${goal} pass den här veckan` }
  }
  if (thisWeek > 0 && dow >= 3) {
    return {
      id: `hem-vecka-${now}`,
      text: `${thisWeek === 1 ? 'Ett pass' : `${thisWeek} pass`} den här veckan. Ska vi få till ett till?`,
      basis: `${thisWeek} av ${goal} pass den här veckan`,
    }
  }
  if (thisWeek === 0 && dow >= 2 && done.length > 0) {
    return { id: `hem-igang-${now}`, text: 'Ett kort pass räcker för att hålla igång veckan.', basis: 'Inga pass ännu den här veckan' }
  }
  return null
}

function pass(d: CoachData, now: string): Nudge | null {
  if (d.activeWorkoutId != null) return null
  const done = d.workouts.filter((w) => w.endedAt).length
  const session = nextSession(done)
  const { week } = programPosition(d.profile.startDate, now)
  const lowForm = isLowForm(d.daily)
  for (const slot of session.slots) {
    const ex = resolveSlot(slot, 'gym', d.profile.equipment)
    const t = computeTarget(ex, slot, d.profile, sessionsFor(ex.id, d.sets), { lowForm, deload: isDeloadWeek(week) })
    if (t.kind === 'increase' && t.kg != null) {
      return {
        id: `pass-oka-${ex.id}-${now}`,
        text: `Dags att öka i ${ex.name.toLowerCase()} idag – ${kg(t.kg)} kg. Du klarade toppen förra gången.`,
        basis: `Pass ${session.id}, dubbel progression`,
      }
    }
  }
  return null
}

function kropp(d: CoachData, now: string): Nudge | null {
  const series = rollingAverage(d.weighins, addDays(now, -27), now)
  if (tooFastTwoWeeks(series)) {
    return {
      id: `kropp-snabbt-${weekStart(now)}`,
      text: 'Du går ner snabbare än 1 % i veckan. Ät lite mer – då behåller du musklerna bättre.',
      basis: '7-dagarssnitt två veckor i rad',
    }
  }
  const rate = weeklyRate(series)
  const w = [...d.waist].sort((a, b) => a.date.localeCompare(b.date))
  const lastW = w.at(-1)
  const earlierW = [...w].reverse().find((x) => lastW && daysBetween(x.date, lastW.date) >= 14)
  if (rate != null && Math.abs(rate) < 0.15 && lastW && earlierW && earlierW.cm - lastW.cm >= 1) {
    return {
      id: `kropp-midja-${weekStart(now)}`,
      text: `Vågen står still, men midjan har minskat ${kg(earlierW.cm - lastW.cm)} cm. Det är också framsteg.`,
      basis: 'Vikttrend och midjemått',
    }
  }
  return null
}

function analys(d: CoachData, now: string): Nudge | null {
  const since = addDays(now, -28)
  const work = d.sets.filter((s) => !s.warmup && s.kg > 0)
  const ids = [...new Set(work.filter((s) => s.date >= since).map((s) => s.exerciseId))]
  const up = ids.filter((id) => {
    const before = work.filter((s) => s.exerciseId === id && s.date < since).map((s) => s.kg)
    const recent = work.filter((s) => s.exerciseId === id && s.date >= since).map((s) => s.kg)
    return before.length > 0 && Math.max(...recent) > Math.max(...before)
  })
  if (up.length >= 2) {
    return {
      id: `analys-styrka-${weekStart(now)}`,
      text: `Du har blivit starkare i ${up.length} övningar den senaste månaden.`,
      basis: up.map((id) => EXERCISES[id]?.name ?? id).join(', '),
    }
  }
  return null
}

/** En gång om dagen, när coachen inte har något annat att säga */
const HELP = (now: string): Nudge => ({ id: `hjalp-${now}`, text: 'Coachen finns här om du behöver hjälp.', basis: '', brief: true })

export function pickNudge(page: CoachPage, d: CoachData, now = today()): Nudge | null {
  if (d.activeWorkoutId != null) return null
  return pickFor(page, d, now) ?? HELP(now)
}

function pickFor(page: CoachPage, d: CoachData, now: string): Nudge | null {
  switch (page) {
    case 'hem':
      return hem(d, now)
    case 'kropp':
      return kropp(d, now)
    case 'pass':
      return pass(d, now)
    case 'analys':
      return analys(d, now) ?? kropp(d, now)
    default:
      return null
  }
}

export const PAGE_LABEL: Record<CoachPage, string> = {
  hem: 'Hem',
  kropp: 'Kropp',
  pass: 'Pass',
  ovningar: 'Övningar',
  analys: 'Analys',
  installningar: 'Inställningar',
}

/** Snabbval i chatten, efter sida */
export const QUICK: Record<CoachPage, string[]> = {
  hem: ['Hur går det för mig?', 'Kortare pass idag?'],
  kropp: ['Varför står vikten still?', 'Hur mycket protein?'],
  pass: ['Hur vet jag om vikten är rätt?', 'Ont någonstans – vad gör jag?'],
  ovningar: ['Vilken övning passar mig?', 'Kan jag byta övning?'],
  analys: ['Vad ska jag förbättra?', 'Hur går det för mig?'],
  installningar: ['Vad ser coachen om mig?'],
}
