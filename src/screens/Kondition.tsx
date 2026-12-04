import { useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react'
import { NumberInput } from '../components/form'
import { Row, Section, formatNumber } from '../components/ui'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { addDays, parseDate, today, weekStart } from '../logic/dates'
import { href } from '../router'

const TYPES = ['Gång på lutande band', 'Cykel', 'Rask promenad', 'Intervaller', 'Annat'] as const

const dateLabel = (d: string) => parseDate(d).toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })

/** Logga konditionspass: typ, minuter och upplevd ansträngning 1–10 */
export function Kondition() {
  const now = today()
  const cardio = useLive(() => db.cardio.toArray(), []) ?? []
  const [type, setType] = useState<string>(TYPES[0])
  const [minutes, setMinutes] = useState<number | null>(35)
  const [rpe, setRpe] = useState(4)
  const [saved, setSaved] = useState(false)

  const ws = weekStart(now)
  const week = cardio.filter((c) => c.date >= ws)
  const recent = [...cardio].filter((c) => c.date >= addDays(now, -28)).sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
  const interval = type === 'Intervaller'

  return (
    <>
      <a className="btn btn--ghost" href={href('hem')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        <ArrowLeft size={18} aria-hidden /> Hem
      </a>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        Kondition
      </h1>
      <p className="small muted" style={{ marginTop: 'var(--s-2)' }}>
        2–3 lugna pass i veckan, 30–45 minuter. Tempot ska vara så lugnt att du kan prata i hela meningar. Plus ett valfritt intervallpass: 6–8 × (1 min hårt / 1 min lätt).
      </p>

      <Section title="Logga pass">
        <div className="chips" role="radiogroup" aria-label="Typ av pass" style={{ marginInline: 0, paddingInline: 0, flexWrap: 'wrap' }}>
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              aria-pressed={type === t}
              className="chip"
              onClick={() => {
                setType(t)
                setSaved(false)
                if (t === 'Intervaller') {
                  setMinutes(20)
                  setRpe(8)
                }
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="field">
          <NumberInput label="Minuter" unit="min" decimals={0} value={minutes} onChange={(v) => { setMinutes(v); setSaved(false) }} />
        </div>
        <div className="field">
          <span className="field-label">
            Ansträngning {rpe} av 10 {rpe <= 4 ? '– lugnt, du kan prata' : rpe <= 6 ? '– medel' : '– hårt'}
          </span>
          <div className="seg seg--block" role="radiogroup" aria-label="Upplevd ansträngning">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rpe === n} className="num" style={{ minWidth: 0, padding: 0 }} onClick={() => { setRpe(n); setSaved(false) }}>
                {n}
              </button>
            ))}
          </div>
          {!interval && rpe > 6 && <p className="field-hint">Lugna pass ska kännas lätta – runt 3–5 av 10.</p>}
        </div>
        <button
          type="button"
          className="btn btn--primary btn--block"
          style={{ marginTop: 'var(--s-5)' }}
          disabled={!minutes || minutes < 1}
          onClick={async () => {
            if (!minutes) return
            await db.cardio.add({ date: now, type, minutes: Math.round(minutes), rpe })
            setSaved(true)
          }}
        >
          {saved ? 'Sparat' : 'Spara passet'}
        </button>
      </Section>

      <Section title="Den här veckan">
        <p>
          <strong className="num" style={{ fontSize: 'var(--num-sm)' }}>
            {week.reduce((m, c) => m + c.minutes, 0)}
          </strong>{' '}
          minuter · {week.filter((c) => c.type !== 'Intervaller').length} lugna · {week.filter((c) => c.type === 'Intervaller').length} intervall
        </p>
      </Section>

      {recent.length > 0 && (
        <Section title="Senaste 4 veckorna">
          <div className="rows">
            {recent.map((c) => (
              <Row
                key={c.id}
                title={c.type}
                sub={`${dateLabel(c.date)} · ansträngning ${c.rpe}/10`}
                end={
                  <>
                    <span className="row-num">{formatNumber(c.minutes)} min</span>
                    <button type="button" className="link-btn" onClick={() => c.id != null && db.cardio.delete(c.id)} aria-label="Ta bort passet">
                      Ta bort
                    </button>
                  </>
                }
              />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}
