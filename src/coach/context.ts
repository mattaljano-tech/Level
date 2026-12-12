import { EXERCISE_LIST, EXERCISES } from '../data/exercises'
import { exerciseMedia } from '../data/media'
import { SESSION_BY_ID } from '../data/program'
import { EQUIPMENT_LABEL, type Equipment, type Exercise, type Place } from '../data/types'
import { db, type SetLog } from '../db/db'
import { ACTIVE_KEY, elapsedMs, type ActiveState } from '../logic/active'
import { addDays, daysBetween, today, weekStart } from '../logic/dates'
import { canDoAtHome, isDeloadWeek, nextSession, programPosition, repLabel, resolveSlot, swapOptions } from '../logic/program'
import { isLowForm, proteinRange, type Overrides } from '../logic/progression'
import { rollingAverage, weeklyRate } from '../logic/stats'
import { buildItems } from '../logic/training'
import type { CoachPage } from './nudges'
import { getPlan } from './plan'
import { FEEL_KEY } from './actions'

/*
 * Underlaget till coachen. Allt räknas här med appens egen logik och skickas
 * som färdiga rader – AI:n får aldrig rådata att tolka fritt.
 * Bilder, namn, Spotify och exakta klockslag skickas aldrig.
 */

const kg = (n: number) => (n % 1 ? n.toFixed(1).replace('.', ',') : String(n))
const one = (n: number) => n.toFixed(1).replace('.', ',')

/** Övningar som går att göra på platsen, för byten under passet */
export function availableAt(place: Place, equipment: Equipment[]): (ex: Exercise) => boolean {
  return (ex) => ex.kind !== 'kondition' && (place === 'gym' || canDoAtHome(ex, equipment))
}

/** Övningar coachen får föreslå för platsen i det pågående passet: programmets byten först, sedan samma muskelgrupp */
export function alternativesFor(active: ActiveState, place: Place, equipment: Equipment[], sessionId: keyof typeof SESSION_BY_ID): { slotIndex: number; current: Exercise; list: Exercise[] } | null {
  const session = SESSION_BY_ID[sessionId]
  const slotIndex = Math.min(active.current, session.slots.length - 1)
  const slot = session.slots[slotIndex]
  if (!slot) return null
  const current = active.swaps[slotIndex] ? EXERCISES[active.swaps[slotIndex]] : resolveSlot(slot, place, equipment)
  const ok = availableAt(place, equipment)
  const programmed = swapOptions(slot, place, equipment)
  const sameGroup = EXERCISE_LIST.filter((e) => e.group === current.group && ok(e))
  const seen = new Set<string>()
  const list = [...programmed, ...sameGroup].filter((e) => e.id !== current.id && !seen.has(e.id) && (seen.add(e.id), true))
  return { slotIndex, current, list }
}

function exLine(ex: Exercise, sex: 'man' | 'kvinna') {
  return `[[${ex.id}]] ${ex.name} (${ex.primary.join(', ')})${exerciseMedia(ex.id, sex) ? ', video finns' : ''}`
}

export async function buildContext(page: CoachPage): Promise<string> {
  const now = today()
  const [profile, workouts, sets, weighins, waist, daily, activeRow, overridesRow, cardio] = await Promise.all([
    db.profile.get('me'),
    db.workouts.toArray(),
    db.sets.toArray(),
    db.weighins.toArray(),
    db.waist.toArray(),
    db.daily.get(now),
    db.kv.get(ACTIVE_KEY),
    db.kv.get('weightOverrides'),
    db.cardio.toArray(),
  ])
  const feel = ((await db.kv.get(FEEL_KEY))?.value as Record<number, string> | undefined) ?? {}
  if (!profile) return ''
  const active = activeRow?.value as ActiveState | undefined
  const overrides = (overridesRow?.value as Overrides | undefined) ?? {}
  const out: string[] = []

  /* Profil */
  const [pLo, pHi] = proteinRange(profile.goalWeightKg)
  out.push(
    'PROFIL',
    `${profile.sex}, ${profile.age} år, ${profile.heightCm} cm. Startvikt ${kg(profile.startWeightKg)} kg, målvikt ${kg(profile.goalWeightKg)} kg.`,
    `Veckomål ${profile.sessionsPerWeek} pass. Hemmautrustning: ${profile.equipment.length ? profile.equipment.map((e) => EQUIPMENT_LABEL[e]).join(', ') : 'ingen'}. Proteinmål ${pLo}–${pHi} g/dag.`,
  )

  /* Program och vecka */
  const done = workouts.filter((w) => w.endedAt)
  const { day, week } = programPosition(profile.startDate, now)
  const ws = weekStart(now)
  const thisWeek = done.filter((w) => w.date >= ws).length
  const last = done.map((w) => w.date).sort().at(-1)
  const next = nextSession(done.length)
  out.push(
    '',
    'PROGRAM',
    `Dag ${day}, vecka ${week}${isDeloadWeek(week) ? ' (återhämtningsvecka: samma vikter, halva seten)' : ''}. ${done.length} pass totalt, ${thisWeek} av ${profile.sessionsPerWeek} den här veckan.`,
    last ? `Senaste passet för ${daysBetween(last, now)} dagar sedan.` : 'Inga pass loggade ännu.',
    ...(() => {
      const recent = done
        .filter((w) => w.id != null && feel[w.id])
        .sort((a, b) => b.endedAt! - a.endedAt!)
        .slice(0, 3)
        .map((w) => `${w.date} pass ${w.sessionId}: ${feel[w.id!]}`)
      return recent.length ? [`Så kändes de senaste passen (användarens svar): ${recent.join('; ')}.`] : []
    })(),
    `Nästa pass i tur: ${next.id} – ${next.title} (${next.focus}): ${next.slots.map((s) => `${EXERCISES[s.exercise]?.name} ${repLabel(s)}`).join('; ')}.`,
  )
  const plan = getPlan()
  if (plan && !active) {
    const bits = [plan.short ? 'kortpass (högst två set per övning)' : '', plan.place ? (plan.place === 'hemma' ? 'tränar hemma' : 'tränar på gym') : '']
    for (const [i, id] of Object.entries(plan.swaps ?? {})) {
      const slot = next.slots[Number(i)]
      if (slot) bits.push(`${EXERCISES[id]?.name} i stället för ${EXERCISES[slot.exercise]?.name}`)
    }
    const txt = bits.filter(Boolean).join(', ')
    if (txt) out.push(`Valt för dagens pass: ${txt}.`)
  }
  if (daily?.sleep != null && daily?.energy != null) {
    out.push(`Dagsform idag: sömn ${daily.sleep}/5, energi ${daily.energy}/5${isLowForm(daily) ? ' – låg, appen håller vikterna idag' : ''}.`)
  }

  /* Kropp */
  const series = rollingAverage(weighins, addDays(now, -27), now)
  const avg = series.at(-1)?.avg
  const rate = weeklyRate(series)
  const wsort = [...waist].sort((a, b) => a.date.localeCompare(b.date))
  const lw = wsort.at(-1)
  const ew = lw ? [...wsort].reverse().find((x) => daysBetween(x.date, lw.date) >= 14) : undefined
  const cardioWeek = cardio.filter((c) => c.date >= ws).reduce((m, c) => m + c.minutes, 0)
  out.push('', 'KROPP')
  out.push(avg != null ? `Vikt 7-dagarssnitt ${one(avg)} kg${rate != null ? `, ${rate < 0 ? 'ner' : 'upp'} ${one(Math.abs(rate))} kg/vecka` : ''}.` : 'Ingen vägning senaste 4 veckorna.')
  if (lw) out.push(`Midja ${kg(lw.cm)} cm${ew ? `, ${ew.cm - lw.cm >= 0 ? 'ner' : 'upp'} ${kg(Math.abs(ew.cm - lw.cm))} cm på ${daysBetween(ew.date, lw.date)} dagar` : ''}.`)
  out.push(`Kondition den här veckan: ${cardioWeek} min.`)

  /* Styrka: bästa vikt senaste 4 veckorna mot tidigare */
  const work = sets.filter((s) => !s.warmup && s.kg > 0)
  const since = addDays(now, -28)
  const lines: string[] = []
  for (const id of [...new Set(work.filter((s) => s.date >= since).map((s) => s.exerciseId))]) {
    const recent = work.filter((s) => s.exerciseId === id && s.date >= since)
    const before = work.filter((s) => s.exerciseId === id && s.date < since)
    const best = Math.max(...recent.map((s) => s.kg))
    const prev = before.length ? Math.max(...before.map((s) => s.kg)) : null
    lines.push(`${EXERCISES[id]?.name ?? id}: ${kg(best)} kg${prev != null ? (best > prev ? ` (+${kg(best - prev)})` : best < prev ? ` (−${kg(prev - best)})` : ' (oförändrat)') : ''}`)
  }
  if (lines.length) out.push('', 'STYRKA (bästa vikt senaste 4 veckorna, jämfört med innan)', lines.slice(0, 10).join('; ') + '.')

  /* Pågående pass */
  const aw = active ? workouts.find((w) => w.id === active.workoutId && !w.endedAt) : undefined
  if (active && aw) {
    const session = SESSION_BY_ID[aw.sessionId]
    const items = buildItems({
      session,
      place: aw.place,
      profile,
      history: sets.filter((s) => s.workoutId !== aw.id),
      overrides,
      swaps: active.swaps,
      lowForm: isLowForm({ date: aw.date, sleep: aw.sleep ?? undefined, energy: aw.energy ?? undefined }),
      deload: aw.deload,
      short: !!aw.short,
    })
    const mine = sets.filter((s) => s.workoutId === aw.id && !s.warmup)
    const logged = (i: number) => mine.filter((s: SetLog) => s.slotIndex === i).sort((a, b) => a.setIndex - b.setIndex)
    const cur = items[Math.min(active.current, items.length - 1)]
    const min = Math.round(elapsedMs(aw.startedAt, active) / 60000)
    out.push(
      '',
      'PÅGÅENDE PASS (användaren tränar just nu)',
      `Pass ${session.id} – ${session.title}, ${aw.place}${aw.short ? ', kortpass' : ''}${aw.deload ? ', återhämtningsvecka' : ''}. ${min} min hittills${active.pausedAt ? ', pausat' : ''}.`,
    )
    items.forEach((it, i) => {
      const l = logged(i)
      const mark = i === active.current ? '→ NU ' : ''
      const plan = it.bodyweight ? 'kroppsvikt' : it.planned[0]?.kg ? `${kg(it.planned[0].kg)} kg` : 'vikt väljs under passet'
      const did = l.length ? ` Gjort: ${l.map((s) => (it.bodyweight ? `${s.reps}` : `${kg(s.kg)}×${s.reps}`)).join(', ')}.` : ''
      out.push(`${mark}${i + 1}. [[${it.exercise.id}]] ${it.exercise.name} ${repLabel(it.slot)}, ${plan}. ${it.target.message}${did}`)
    })
    if (active.current >= items.length) out.push('Alla övningar är klara.')
    const alt = alternativesFor(active, aw.place, profile.equipment, aw.sessionId)
    if (alt && cur) {
      out.push('', `ALTERNATIV till ${alt.current.name} (går att göra ${aw.place === 'gym' ? 'på gymmet' : 'hemma'}, likvärdiga först):`, ...alt.list.slice(0, 8).map((e) => exLine(e, profile.sex)))
    }
  }

  out.push(
    '',
    'SÅ VISAR DU ÖVNINGAR',
    'När du föreslår en övning som finns i listorna ovan: skriv dess kod exakt, t.ex. [[benpress]]. Appen visar då namn, video och en knapp så användaren kan byta direkt under passet. Använd bara koder som står ovan. Skriv inte övningens namn bredvid koden – appen sätter dit det. Föreslå högst tre. Finns inget som passar kan du nämna en annan övning med vanligt namn och säga att den inte finns i appen.',
    'Före passet fungerar Byt-knappen också: bytet gäller dagens pass.',
    'SVARSKNAPPAR: Avsluta varje svar med 2–3 korta svar som användaren kan trycka på, på en egen sista rad, så här: [[svar: Ja, gör så | Visa fler alternativ | Nej tack]]. Skriv dem som användaren själv skulle säga dem, högst fem ord var.',
    `Användaren är på sidan: ${page}.`,
  )
  /* Övningsbiblioteket – så att coachen kan peka på appens egna övningar */
  const groups = new Map<string, string[]>()
  for (const e of EXERCISE_LIST) {
    if (e.kind === 'kondition') continue
    const g = groups.get(e.group) ?? []
    g.push(`[[${e.id}]] ${e.name}`)
    groups.set(e.group, g)
  }
  out.push('', 'ÖVNINGSBIBLIOTEK I APPEN', ...[...groups].map(([g, l]) => `${g}: ${l.join(', ')}`))

  return out.join('\n')
}
