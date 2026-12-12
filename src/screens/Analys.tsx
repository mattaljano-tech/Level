import { useEffect, useMemo, useState } from 'react'
import { BarChart, HeatGrid, LineChart } from '../components/analysis'
import { Empty, Kpi, Row, Section, Segmented, formatNumber } from '../components/ui'
import { EXERCISES } from '../data/exercises'
import { PROGRAM } from '../data/program'
import { MUSCLE_GROUPS } from '../data/types'
import { db, type Photo } from '../db/db'
import { useLive } from '../hooks/useLive'
import { addDays, daysBetween, parseDate, today, weekStart } from '../logic/dates'
import { e1rm } from '../logic/session'
import { rollingAverage } from '../logic/stats'
import { useProfile } from '../profile'
import { href } from '../router'
import { FEEL_KEY } from '../coach/keys'
import { SESSION_BY_ID } from '../data/program'

type Period = '4v' | '12v' | 'allt'

const short = (d: string) => parseDate(d).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })
const weekNo = (d: string) => {
  const date = parseDate(d)
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7)
}

export function Analys() {
  const profile = useProfile()
  const now = today()
  const [period, setPeriod] = useState<Period>('12v')

  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const waist = useLive(() => db.waist.toArray(), []) ?? []
  const workouts = useLive(() => db.workouts.toArray(), []) ?? []
  const feel = (useLive(() => db.kv.get(FEEL_KEY), [])?.value as Record<number, string> | undefined) ?? {}
  const sets = useLive(() => db.sets.toArray(), []) ?? []
  const cardio = useLive(() => db.cardio.toArray(), []) ?? []
  const photos = useLive(() => db.photos.toArray(), []) ?? []
  const lightWeeks = (useLive(() => db.kv.get('lightWeeks'), [])?.value as string[] | undefined) ?? []

  // Periodens start: måndag för 4/12 veckor sedan, eller programstart
  // …men aldrig före programstart: veckor innan man började ska inte räknas som missade
  const programFrom = weekStart(profile.startDate < now ? profile.startDate : now)
  const periodFrom = period === 'allt' ? programFrom : weekStart(addDays(now, -7 * (period === '4v' ? 3 : 11)))
  const from = periodFrom < programFrom ? programFrom : periodFrom
  const weeks = useMemo(() => {
    const out: string[] = []
    for (let w = from; w <= now; w = addDays(w, 7)) out.push(w)
    return out
  }, [from, now])
  const xLabels: [string, string] = [short(from), 'idag']

  /* Vikt */
  const avg = useMemo(() => rollingAverage(weighins, from, now), [weighins, from, now])
  const raw = weighins.filter((w) => w.date >= from && w.date <= now)
  const avgFirst = avg[0]?.avg
  const avgLast = avg[avg.length - 1]?.avg
  // Förändring kräver minst en veckas snitt – annars visas ett streck i stället för 0,0
  const change = avg.length >= 7 && avgFirst != null && avgLast != null ? avgLast - avgFirst : null

  /* Takt per vecka: snitt sista dagen i veckan jämfört med veckan innan (positivt = ned) */
  const allAvg = useMemo(() => rollingAverage(weighins, addDays(from, -7), now), [weighins, from, now])
  const avgAt = (d: string) => [...allAvg].reverse().find((p) => p.date <= d)?.avg
  const rateBars = weeks.map((w) => {
    const end = addDays(w, 6) > now ? now : addDays(w, 6)
    const a = avgAt(end)
    const b = avgAt(addDays(end, -7))
    const v = a != null && b != null ? b - a : 0
    return { label: `v${weekNo(w)}`, value: Math.round(v * 100) / 100, tip: `vecka ${weekNo(w)}${v < 0 ? ' (upp)' : ''}` }
  })
  const bw = avgLast ?? profile.startWeightKg
  const band: [number, number] = [bw * 0.005, bw * 0.01]

  /* Midja */
  const waistIn = [...waist].filter((w) => w.date >= from).sort((a, b) => a.date.localeCompare(b.date))

  /* Styrka per övning */
  const work = useMemo(() => sets.filter((s) => !s.warmup && s.kg > 0), [sets])
  const exercisesWithData = [...new Set(work.map((s) => s.exerciseId))].filter((id) => EXERCISES[id])
  const programOrder = PROGRAM.flatMap((p) => p.slots.map((sl) => sl.exercise))
  exercisesWithData.sort((a, b) => (programOrder.indexOf(a) + 1 || 99) - (programOrder.indexOf(b) + 1 || 99))
  const [exId, setExId] = useState<string | null>(null)
  useEffect(() => {
    if (!exId && exercisesWithData.length) setExId(exercisesWithData[0])
  }, [exId, exercisesWithData])
  const strength = useMemo(() => {
    if (!exId) return []
    const byWorkout = new Map<number, { date: string; best: number }>()
    for (const s of work) {
      if (s.exerciseId !== exId || s.date < from) continue
      const v = e1rm(s.kg, s.reps)
      const cur = byWorkout.get(s.workoutId)
      if (!cur || v > cur.best) byWorkout.set(s.workoutId, { date: s.date, best: v })
    }
    return [...byWorkout.values()].sort((a, b) => a.date.localeCompare(b.date))
  }, [exId, work, from])

  /* Volym per muskelgrupp och vecka (antal arbetsset) */
  const groups = MUSCLE_GROUPS.filter((g) => g !== 'Kondition')
  const volumeRows = groups.map((g) => ({
    label: g,
    cells: weeks.map((w) => {
      const n = sets.filter((s) => !s.warmup && s.date >= w && s.date <= addDays(w, 6) && EXERCISES[s.exerciseId]?.group === g).length
      return { value: n, tip: `v${weekNo(w)}` }
    }),
  }))
  const volMax = Math.max(1, ...volumeRows.flatMap((r) => r.cells.map((c) => c.value)))

  /* Närvaro: veckor × pass */
  const doneW = workouts.filter((w) => w.endedAt)
  const attendRows = PROGRAM.map((p) => ({
    label: `Pass ${p.id}`,
    cells: weeks.map((w) => ({
      value: doneW.filter((x) => x.sessionId === p.id && x.date >= w && x.date <= addDays(w, 6)).length,
      tip: `v${weekNo(w)}`,
      muted: lightWeeks.includes(w),
    })),
  }))

  /* Kondition per vecka */
  const cardioBars = weeks.map((w) => ({
    label: `v${weekNo(w)}`,
    value: cardio.filter((c) => c.date >= w && c.date <= addDays(w, 6)).reduce((m, c) => m + c.minutes, 0),
    tip: `vecka ${weekNo(w)}`,
  }))

  /* Personbästa */
  const pbs = useMemo(() => {
    const best = new Map<string, { kg: number; reps: number; e: number; date: string }>()
    for (const s of work) {
      const e = e1rm(s.kg, s.reps)
      const cur = best.get(s.exerciseId)
      if (!cur || e > cur.e) best.set(s.exerciseId, { kg: s.kg, reps: s.reps, e, date: s.date })
    }
    return [...best.entries()].sort((a, b) => b[1].date.localeCompare(a[1].date))
  }, [work])

  const trainedWeeks = weeks.filter((w) => doneW.some((x) => x.date >= w && x.date <= addDays(w, 6))).length
  const countedWeeks = weeks.filter((w) => !lightWeeks.includes(w)).length

  return (
    <>
      <div className="section-head">
        <h1 className="page-title">Analys</h1>
        <Segmented<Period>
          label="Period"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '4v', label: '4 v' },
            { value: '12v', label: '12 v' },
            { value: 'allt', label: 'Allt' },
          ]}
        />
      </div>

      <div className="kpis" style={{ marginTop: 'var(--s-3)' }}>
        <Kpi label="Förändring" value={change == null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${formatNumber(Math.abs(change), 1)}`} unit={change == null ? undefined : 'kg'} />
        <Kpi label="Veckor med pass" value={`${trainedWeeks}/${countedWeeks || weeks.length}`} />
        <Kpi label="Pass" value={String(doneW.filter((w) => w.date >= from).length)} />
      </div>

      <Section title="Din vikt (snitt av 7 dagar)">
        {raw.length < 3 ? (
          <Empty title="Här växer din kurva fram">
            <p className="small muted">Väg dig några morgnar till, så ritas linjen. En vägning i veckan räcker också – det blir bara en lugnare kurva.</p>
          </Empty>
        ) : (
          <>
        <LineChart
          ariaLabel="Vikt, 7-dagarssnitt med enskilda vägningar"
          line={avg.map((p) => ({ x: daysBetween(from, p.date), y: p.avg, label: short(p.date) }))}
          dots={raw.map((p) => ({ x: daysBetween(from, p.date), y: p.kg, label: short(p.date) }))}
          unit="kg"
          xLabels={xLabels}
        />
        <p className="small muted chart-note">Linjen är snittet av 7 dagar, prickarna är enskilda vägningar.</p>
          </>
        )}
      </Section>

      <Section title="Viktförändring per vecka">
        {raw.length < 3 ? (
          <p className="small muted">Staplarna dyker upp efter en veckas vägningar.</p>
        ) : (
          <>
        <BarChart ariaLabel="Viktnedgång per vecka" bars={rateBars} unit="kg ned" decimals={2} band={band} />
        <p className="small muted chart-note">
          Det skuggade bandet är lagom takt för dig, {formatNumber(band[0], 1)}–{formatNumber(band[1], 1)} kg i veckan.
        </p>
          </>
        )}
      </Section>

      {waistIn.length > 0 && (
        <Section title="Midjemått">
          <LineChart ariaLabel="Midjemått" line={waistIn.map((w) => ({ x: daysBetween(from, w.date), y: w.cm, label: short(w.date) }))} unit="cm" xLabels={xLabels} height={150} />
        </Section>
      )}

      <Section title="Styrka – beräknat max för ett lyft">
        {exercisesWithData.length === 0 ? (
          <p className="small muted">Kurvan dyker upp efter ditt första pass. Den visar hur tungt du skulle orka ett enda lyft – så syns styrkan även när du kör flera lyft per set.</p>
        ) : (
          <>
            <div className="chips" role="group" aria-label="Välj övning" style={{ marginBottom: 'var(--s-3)' }}>
              {exercisesWithData.map((id) => (
                <button key={id} type="button" className="chip" aria-pressed={exId === id} onClick={() => setExId(id)}>
                  {EXERCISES[id].name}
                </button>
              ))}
            </div>
            {strength.length < 2 ? (
              <p className="small muted">Kurvan ritas när du har gjort {exId ? EXERCISES[exId]?.name.toLowerCase() : 'övningen'} två gånger.</p>
            ) : (
            <LineChart ariaLabel={`Beräknat max, ${exId ? EXERCISES[exId]?.name : ''}`} line={strength.map((p) => ({ x: daysBetween(from, p.date), y: p.best, label: short(p.date) }))} unit="kg" xLabels={xLabels} height={160} />
            )}
          </>
        )}
      </Section>

      <Section title="Träning per muskelgrupp">
        <p className="small muted chart-note" style={{ marginTop: 0, marginBottom: 'var(--s-2)' }}>Antal set per vecka – ju mörkare orange, desto fler.</p>
        <HeatGrid ariaLabel="Antal arbetsset per muskelgrupp och vecka" rows={volumeRows} colLabels={[`v${weekNo(from)}`, `v${weekNo(now)}`]} max={volMax} unit="set" />
      </Section>

      <Section title="Närvaro">
        <HeatGrid ariaLabel="Genomförda pass per vecka" rows={attendRows} colLabels={[`v${weekNo(from)}`, `v${weekNo(now)}`]} max={1} unit="pass" />
        <p className="small muted chart-note">Streckade rutor är lätta veckor. Passen turas om, så tomma rutor är helt i sin ordning.</p>
      </Section>

      <Section title="Kondition per vecka">
        <BarChart ariaLabel="Konditionsminuter per vecka" bars={cardioBars} unit="min" emptyText="Inget konditionspass loggat än. En rask promenad räknas också." />
      </Section>

      <Section title="Så kändes passen">
        {(() => {
          const rows = workouts
            .filter((w) => w.endedAt && w.id != null && feel[w.id])
            .sort((a, b) => b.endedAt! - a.endedAt!)
            .slice(0, 8)
          if (!rows.length) return <p className="small muted">Svara på coachens fråga efter passet, så syns det här – och appen tar hänsyn till det nästa pass.</p>
          const word: Record<string, string> = { lätt: 'Lätt', lagom: 'Lagom', tungt: 'Tungt', ont: 'Något gjorde ont' }
          return (
            <div className="rows">
              {rows.map((w) => (
                <Row
                  key={w.id}
                  title={`Pass ${w.sessionId} – ${SESSION_BY_ID[w.sessionId]?.title ?? ''}`}
                  sub={new Intl.DateTimeFormat('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(w.date))}
                  end={<span className={feel[w.id!] === 'tungt' || feel[w.id!] === 'ont' ? 'feel feel--hard' : 'feel'}>{word[feel[w.id!]] ?? feel[w.id!]}</span>}
                />
              ))}
            </div>
          )
        })()}
      </Section>

      <Section title="Personbästa">
        {pbs.length === 0 ? (
          <p className="small muted">Ditt första personbästa kommer redan andra gången du gör en övning.</p>
        ) : (
          <div className="rows">
            {pbs.map(([id, p]) => (
              <Row
                key={id}
                href={href('ovningar', id)}
                title={EXERCISES[id]?.name ?? id}
                sub={`${short(p.date)} · motsvarar ca ${formatNumber(p.e, 1)} kg i ett enda lyft`}
                end={<span className="row-num">{formatNumber(p.kg, p.kg % 1 ? 1 : 0)} kg × {p.reps}</span>}
              />
            ))}
          </div>
        )}
      </Section>

      <PhotoCompare photos={photos} />
    </>
  )
}

/* ---------- Progressbilder sida vid sida ---------- */

function PhotoCompare({ photos }: { photos: Photo[] }) {
  const sorted = useMemo(() => [...photos].sort((a, b) => a.date.localeCompare(b.date) || (a.id ?? 0) - (b.id ?? 0)), [photos])
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)
  const left = sorted.find((p) => p.id === a) ?? sorted[0]
  const right = sorted.find((p) => p.id === b) ?? sorted[sorted.length - 1]

  return (
    <Section title="Progressbilder">
      {sorted.length < 2 ? (
        <p className="small muted">
          Lägg till minst två bilder under <a href={href('hem', 'kropp')}>Vikt och kropp</a> för att jämföra.
        </p>
      ) : (
        <>
          <div className="compare">
            <PhotoPick photos={sorted} selected={left} onPick={setA} />
            <PhotoPick photos={sorted} selected={right} onPick={setB} />
          </div>
          {left && right && (
            <p className="small muted chart-note">
              {daysBetween(left.date, right.date)} dagar mellan bilderna.
            </p>
          )}
        </>
      )}
    </Section>
  )
}

function PhotoPick({ photos, selected, onPick }: { photos: Photo[]; selected: Photo | undefined; onPick: (id: number) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!selected) return
    const u = URL.createObjectURL(selected.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [selected])
  return (
    <div className="compare-col">
      <div className="photo">{url && <img src={url} alt={selected ? `Progressbild ${short(selected.date)}` : ''} />}</div>
      <label className="compare-select">
        <span className="sr-only">Välj bild</span>
        <select value={selected?.id ?? ''} onChange={(e) => onPick(Number(e.target.value))}>
          {photos.map((p) => (
            <option key={p.id} value={p.id}>
              {short(p.date)}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
