import { saveMood } from '../components/home'
import { EQUIPMENT_LABEL, type Equipment } from '../data/types'
import { db } from '../db/db'
import { today } from '../logic/dates'
import { patchPlan } from './plan'
import { FEEL_KEY } from './keys'
import { ACTIVE_KEY, type ActiveState } from '../logic/active'
import { alternativesFor } from './context'

/*
 * Knappar som appen sköter själv – i bubblan och i chatten.
 * Allt görs med appens egen logik (dagsform, kortpass, plats). Ingen AI, inget nät.
 */

export interface ChipResult {
  /** Coachens svar */
  reply?: string
  /** Nästa knappar, t.ex. kroppsdelar */
  chips?: string[]
  /** Skicka den här frågan till AI-chatten */
  chat?: string
  /** Stäng coachen och gå till passet */
  close?: boolean
}

export const BODY_PARTS = ['Knä', 'Axel', 'Ländrygg', 'Höft', 'Armbåge eller handled']
const BODY: Record<string, string> = { Knä: 'knät', Axel: 'axeln', Ländrygg: 'ländryggen', Höft: 'höften', 'Armbåge eller handled': 'armbågen eller handleden' }


async function saveFeel(label: string) {
  const ended = (await db.workouts.toArray()).filter((w) => w.endedAt).sort((a, b) => b.endedAt! - a.endedAt!)[0]
  if (!ended?.id) return
  const cur = ((await db.kv.get(FEEL_KEY))?.value as Record<number, string> | undefined) ?? {}
  await db.kv.put({ key: FEEL_KEY, value: { ...cur, [ended.id]: label.toLowerCase() } })
}

/** Alla etiketter som appen själv kan svara på */
export const LOCAL_CHIPS = new Set([
  'Pigg',
  'Lite trött',
  'Sov dåligt',
  'Ont om tid',
  'Kör hemma',
  'Kör på gym',
  'Ont någonstans',
  'Något gjorde ont',
  'Kör som vanligt',
  'Ja, lättare',
  'Lätt',
  'Lagom',
  'Tungt',
  'Till passet',
  'Upptaget – byt övning',
  'Byt övning',
  'Det känns för tungt',
  'Det är tungt',
  'Bra',
  'Bra nu',
  'Fortfarande ont',
  ...BODY_PARTS,
])

export async function runChip(label: string, opts: { equipment: Equipment[]; aiOk: boolean }): Promise<ChipResult | null> {
  switch (label) {
    case 'Pigg':
      await saveMood(today(), 'pigg')
      return { reply: 'Grymt! Kör på – passet ligger klart.' }
    case 'Lite trött':
    case 'Sov dåligt':
      await saveMood(today(), 'trott')
      return { reply: 'Noterat. Appen håller vikterna idag. Ett lugnt pass räknas lika mycket som ett tungt.' }
    case 'Ont om tid':
      patchPlan({ short: true })
      return { reply: 'Klart – kortpass idag. Högst två set per övning, ungefär 30 minuter.' }
    case 'Kör hemma': {
      patchPlan({ place: 'hemma', swaps: undefined })
      const eq = opts.equipment.length ? opts.equipment.map((e) => EQUIPMENT_LABEL[e].toLowerCase()).join(', ') : 'kroppsvikt'
      return { reply: `Hemmapass idag med ${eq}. Appen väljer hemmavarianterna.` }
    }
    case 'Kör på gym':
      patchPlan({ place: 'gym', swaps: undefined })
      return { reply: 'Gympass idag. Övningarna är tillbaka till gymvarianterna.' }
    case 'Ja, lättare':
      patchPlan({ short: true })
      await saveMood(today(), 'trott')
      return { reply: 'Klart – kortpass och samma vikter som sist. Det viktiga idag är att du är igång igen.' }
    case 'Kör som vanligt':
      return { reply: 'Kör hårt! Passet ligger klart.' }
    case 'Lätt':
      await saveFeel(label)
      return { reply: 'Snyggt! Där du klarade toppen av intervallet ökar appen vikten nästa gång.' }
    case 'Lagom':
      await saveFeel(label)
      return { reply: 'Perfekt nivå. Appen fortsätter som planerat.' }
    case 'Tungt':
      await saveFeel(label)
      return { reply: 'Noterat – nästa pass håller appen vikterna. Sov och ät gott.' }
    case 'Bra':
      return { reply: 'Grymt, kör på!' }
    case 'Det är tungt':
      return { reply: 'Okej. Kör resten med bra teknik och logga det du klarar – appen sänker vikten själv om det behövs.' }
    case 'Bra nu':
      return { reply: 'Skönt! Kör på, men känn efter och hoppa över det som gör ont.' }
    case 'Ont någonstans':
    case 'Fortfarande ont':
    case 'Något gjorde ont':
      if (label === 'Något gjorde ont') await saveFeel('ont')
      return { reply: 'Var gör det ont?', chips: BODY_PARTS }
    case 'Till passet':
      return { close: true }
    case 'Byt övning':
    case 'Upptaget – byt övning': {
      const active = (await db.kv.get(ACTIVE_KEY))?.value as ActiveState | undefined
      const w = active ? await db.workouts.get(active.workoutId) : undefined
      const alt = active && w && !w.endedAt ? alternativesFor(active, w.place, opts.equipment, w.sessionId) : null
      if (!alt || !alt.list.length) return { reply: 'Jag hittar inget likvärdigt byte för den här övningen just nu.' }
      // Koderna visas som kort med bild, video och Byt-knapp
      return { reply: `Likvärdiga byten för ${alt.current.name}:\n${alt.list.slice(0, 3).map((e) => `[[${e.id}]]`).join(' ')}`, chips: ['Upptaget – byt övning', 'Det känns för tungt'] }
    }
    case 'Det känns för tungt':
      return {
        reply: 'Gör så många reps du klarar med bra teknik och logga dem som de blev. Kommer du under botten av intervallet två pass i rad sänker appen vikten själv.',
        chips: ['Upptaget – byt övning', 'Hur går passet?'],
      }
  }
  if (BODY[label]) {
    const part = BODY[label]
    if (opts.aiOk) return { chat: `Jag har ont i ${part}. Hur ska jag göra med passet?` }
    return {
      reply: `Hoppa över övningar som gör ont i ${part} och kör resten lugnt. Gör det fortfarande ont om några dagar, eller är det en skarp smärta – kontakta 1177.`,
      chips: ['Till passet'],
    }
  }
  return null
}
