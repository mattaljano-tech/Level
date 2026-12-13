import { useEffect, useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react'
import { Row, Section } from '../components/ui'
import { EXERCISES } from '../data/exercises'
import { MOBILITY, MOBILITY_KEY, type MobilityLog, type MobilityRoutine } from '../data/mobility'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { useNow } from '../hooks/useNow'
import { addDays, parseDate, today, weekStart } from '../logic/dates'
import { href } from '../router'

const dateLabel = (d: string) => parseDate(d).toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })

/** Rörlighet och balans: tre kortpass på 7–9 minuter. Räknas inte mot veckomålet. */
export function Rorlighet() {
  const now = today()
  const log = (useLive(() => db.kv.get(MOBILITY_KEY), [])?.value as MobilityLog[] | undefined) ?? []
  const [open, setOpen] = useState<MobilityRoutine | null>(null)
  const week = log.filter((l) => l.date >= weekStart(now))
  const recent = log.filter((l) => l.date >= addDays(now, -28)).slice(-8).reverse()

  if (open)
    return (
      <RoutinePlayer
        routine={open}
        onClose={() => setOpen(null)}
        onDone={async () => {
          await db.kv.put({ key: MOBILITY_KEY, value: [...log, { date: now, routine: open.id }].slice(-200) })
          setOpen(null)
        }}
      />
    )

  return (
    <>
      <a className="btn btn--ghost" href={href('hem')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        <ArrowLeft size={18} aria-hidden /> Hem
      </a>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        Rörlighet och balans
      </h1>
      <p className="small muted" style={{ marginTop: 'var(--s-2)' }}>
        Korta pass utan vikter. Gör dem en vilodag, på morgonen eller som uppvärmning. De räknas inte mot veckomålet – allt du gör är en bonus.
      </p>

      <Section title="Välj pass">
        <div className="rows">
          {MOBILITY.map((r) => (
            <Row key={r.id} title={r.title} sub={r.sub} onClick={() => setOpen(r)} end={<span className="row-num">{r.minutes} min</span>} />
          ))}
        </div>
      </Section>

      {recent.length > 0 && (
        <Section title={`Senaste veckorna · ${week.length} den här veckan`}>
          <div className="rows">
            {recent.map((l, i) => (
              <Row key={i} title={MOBILITY.find((r) => r.id === l.routine)?.title ?? l.routine} sub={dateLabel(l.date)} />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

function RoutinePlayer({ routine, onClose, onDone }: { routine: MobilityRoutine; onClose: () => void; onDone: () => void }) {
  const [i, setI] = useState(0)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [side, setSide] = useState(0)
  const nowMs = useNow(250, endsAt != null)
  const step = routine.steps[i]
  const ex = EXERCISES[step.exercise]
  const left = endsAt != null ? Math.max(0, Math.ceil((endsAt - nowMs) / 1000)) : null
  const last = i === routine.steps.length - 1

  // Per sida: timern körs en gång till för andra sidan
  useEffect(() => {
    if (left !== 0) return
    if (step.perSide && side === 0) {
      setSide(1)
      setEndsAt(Date.now() + step.seconds! * 1000)
    } else setEndsAt(null)
  }, [left, side, step])

  const next = () => {
    setEndsAt(null)
    setSide(0)
    if (last) onDone()
    else setI(i + 1)
  }

  return (
    <>
      <button type="button" className="btn btn--ghost" onClick={onClose} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        <ArrowLeft size={18} aria-hidden /> Avbryt
      </button>
      <span className="label" style={{ display: 'block', marginTop: 'var(--s-3)' }}>
        {routine.title} · {i + 1} av {routine.steps.length}
      </span>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        {ex?.name ?? step.exercise}
      </h1>
      <p className="hero-sets num" style={{ marginTop: 'var(--s-3)' }}>
        {step.dose}
      </p>

      {ex && (
        <div className="card-more" style={{ marginTop: 'var(--s-4)' }}>
          <p>{ex.setup}</p>
          <ol style={{ paddingLeft: '1.2em', marginTop: 'var(--s-3)' }}>
            {ex.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <a className="link-btn" href={href('ovningar', ex.id)} style={{ marginTop: 'var(--s-3)', display: 'inline-block' }}>
            Mer om övningen
          </a>
        </div>
      )}

      {step.seconds && (
        <div style={{ marginTop: 'var(--s-5)' }}>
          {left != null ? (
            <p className="big-value num" aria-live="polite">
              {left}
              <span className="kpi-unit">s{step.perSide ? (side === 0 ? ' · sida 1' : ' · sida 2') : ''}</span>
            </p>
          ) : (
            <button type="button" className="btn btn--secondary btn--block" onClick={() => setEndsAt(Date.now() + step.seconds! * 1000)}>
              Starta {step.seconds} sekunder{step.perSide ? ' per sida' : ''}
            </button>
          )}
        </div>
      )}

      <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 'var(--s-4)' }} onClick={next}>
        {last ? 'Klart' : 'Nästa övning'}
      </button>
    </>
  )
}
