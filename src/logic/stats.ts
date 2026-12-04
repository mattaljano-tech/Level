import type { WeighIn, Workout } from '../db/db'
import { addDays, daysBetween, weekStart } from './dates'

export interface AvgPoint {
  date: string
  avg: number
}

/** 7-dagars glidande medel för varje dag i fönstret där det finns minst en vägning */
export function rollingAverage(weighins: WeighIn[], from: string, to: string): AvgPoint[] {
  const sorted = [...weighins].sort((a, b) => a.date.localeCompare(b.date))
  const out: AvgPoint[] = []
  const days = daysBetween(from, to)
  for (let i = 0; i <= days; i++) {
    const d = addDays(from, i)
    const lo = addDays(d, -6)
    const win = sorted.filter((w) => w.date >= lo && w.date <= d)
    if (win.length) out.push({ date: d, avg: win.reduce((s, w) => s + w.kg, 0) / win.length })
  }
  return out
}

/** Takt i kg/vecka: skillnaden mellan dagens snitt och snittet för 7 dagar sedan */
export function weeklyRate(series: AvgPoint[]): number | null {
  if (series.length < 2) return null
  const last = series[series.length - 1]
  const target = addDays(last.date, -7)
  const prev = [...series].reverse().find((p) => p.date <= target)
  if (!prev) return null
  const days = daysBetween(prev.date, last.date)
  return ((last.avg - prev.avg) / days) * 7
}

export interface WeekCount {
  start: string
  count: number
}

/** Antal genomförda pass per vecka (måndag–söndag), de senaste n veckorna */
export function weeklyCounts(workouts: Workout[], now: string, n: number): WeekCount[] {
  const thisWeek = weekStart(now)
  const weeks: WeekCount[] = []
  for (let i = n - 1; i >= 0; i--) weeks.push({ start: addDays(thisWeek, -7 * i), count: 0 })
  for (const w of workouts) {
    if (!w.endedAt) continue
    const ws = weekStart(w.date)
    const hit = weeks.find((x) => x.start === ws)
    if (hit) hit.count++
  }
  return weeks
}

/**
 * Streak = veckor i rad med minst ett pass. Veckomålet är en bonus, aldrig ett krav.
 * - Innevarande vecka räknas om du har tränat, annars hoppas den över (veckan är inte slut).
 * - "Lätta veckor" (sjuk, resa, mycket på jobbet) pausar streaken i stället för att bryta den.
 */
export function weekStreak(weeks: WeekCount[], lightWeeks: string[] = []): number {
  let streak = 0
  for (let i = weeks.length - 1; i >= 0; i--) {
    const w = weeks[i]
    const current = i === weeks.length - 1
    if (w.count > 0) streak++
    else if (current || lightWeeks.includes(w.start)) continue
    else break
  }
  return streak
}

/**
 * Snabbare än 1 % av kroppsvikten per vecka två veckor i rad?
 * Jämför snittet i dag med för 7 och 14 dagar sedan.
 */
export function tooFastTwoWeeks(series: AvgPoint[]): boolean {
  if (series.length < 2) return false
  const last = series[series.length - 1]
  const at = (days: number) => [...series].reverse().find((p) => p.date <= addDays(last.date, -days))
  const w1 = at(7)
  const w2 = at(14)
  if (!w1 || !w2) return false
  const loss1 = w1.avg - last.avg
  const loss2 = w2.avg - w1.avg
  return loss1 > w1.avg * 0.01 && loss2 > w2.avg * 0.01
}
