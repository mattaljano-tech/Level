import type { Exercise } from './types'

/*
 * Hur nära failure varje övning ska köras. Failure ger lite extra för musklerna men kostar
 * återhämtning och ökar teknikrisken i tunga lyft – därför bara på sista setet i säkra övningar.
 *   reserv   – tunga basövningar: 1–3 lyft kvar
 *   nara     – sista setet 0–1 kvar
 *   max      – sista setet till teknisk failure
 *   kontroll – hållövningar och bålkontroll, ingen failure
 */
export type Effort = 'reserv' | 'nara' | 'max' | 'kontroll'

const RESERV = [
  'knaboj', 'frontboj', 'gobletknaboj', 'gobletknaboj-kb', 'marklyft', 'marklyft-hantlar', 'kb-marklyft',
  'rumansk-marklyft', 'rumansk-marklyft-hantlar', 'enbens-marklyft', 'skivstangsrodd', 'bankpress',
  'bulgariska-utfall', 'gaende-utfall', 'step-up', 'kb-swings', 'dips', 'stoldips', 'pike-armhavningar', 'tempoknaboj',
]
const NARA = [
  'hip-thrust', 'hip-thrust-hemma', 'benpress', 'hantelpress', 'hantelpress-golv', 'lutande-hantelpress',
  'hantelpress-axlar', 'axelpress-band', 'hantelrodd', 'kabelrodd', 'brostodd-hantelrodd', 'bandrodd', 'knaboj-stol',
  'tricepsextension',
]
const MAX = ['latsdrag', 'latsdrag-band', 'chins']
const KONTROLL = ['planka', 'sidoplanka', 'pallof-press', 'pallof-band', 'dead-bug', 'ytw', 'superman-rodd', 'hoftabduktion']

export function effortOf(ex: Exercise): Effort | null {
  if (ex.kind === 'kondition' || ex.kind === 'rorlighet') return null
  if (RESERV.includes(ex.id)) return 'reserv'
  if (NARA.includes(ex.id)) return 'nara'
  if (KONTROLL.includes(ex.id)) return 'kontroll'
  if (MAX.includes(ex.id)) return 'max'
  // Isolering, maskiner, kablar och säkra kroppsviktsövningar (chins, armhävningar, curl)
  return ex.kind === 'bas' && ex.load !== 'kroppsvikt' ? 'nara' : 'max'
}

/** Kort rad på övningskortet. Under inkörningen gäller samma marginal för alla övningar. */
export function effortText(ex: Exercise, intro: boolean): string | null {
  const e = effortOf(ex)
  if (!e) return null
  if (intro) return e === 'kontroll' ? 'Kvalitet före antal.' : 'Inkörning: lämna 2–3 lyft i reserv i alla set.'
  switch (e) {
    case 'reserv':
      return 'Lämna 1–3 lyft i reserv. Sluta när tekniken börjar ändras.'
    case 'nara':
      return 'Sista setet: kör tills du har högst ett lyft kvar.'
    case 'max':
      return 'Sista setet: kör tills du inte klarar ett till med bra teknik.'
    case 'kontroll':
      return 'Kvalitet före antal – ingen failure.'
  }
}
