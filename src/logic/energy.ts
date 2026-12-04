import type { Sex, SessionsPerWeek } from '../data/types'

/*
 * Energibehov enligt Mifflin-St Jeor × aktivitetsfaktor.
 * Ingen kaloriloggning i appen – siffran är en riktning, inte en regel.
 */

export function bmr(sex: Sex, kg: number, heightCm: number, age: number): number {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'man' ? 5 : -161)
}

/** Styrkepass + 2–3 lugna konditionspass i veckan */
const ACTIVITY: Record<SessionsPerWeek, number> = { 2: 1.4, 3: 1.45, 4: 1.55, 5: 1.6 }

const round50 = (n: number) => Math.round(n / 50) * 50

export interface EnergyNeed {
  bmr: number
  maintenance: number
  target: number
  /** true om underskottet begränsats för att inte gå under BMR */
  cappedAtBmr: boolean
}

export function energyNeed(opts: { sex: Sex; kg: number; heightCm: number; age: number; sessionsPerWeek: SessionsPerWeek }): EnergyNeed {
  const b = bmr(opts.sex, opts.kg, opts.heightCm, opts.age)
  const maintenance = b * ACTIVITY[opts.sessionsPerWeek]
  const deficit = maintenance * 0.8
  // Föreslå aldrig ett intag under beräknad BMR
  const target = Math.max(deficit, b)
  return { bmr: round50(b), maintenance: round50(maintenance), target: round50(target), cappedAtBmr: deficit < b }
}
