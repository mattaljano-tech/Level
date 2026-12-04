import { useState } from 'react'
import { ArrowLeft } from '@phosphor-icons/react'
import { CountUp, Kpi, MediaPlaceholder, Section, Segmented, SetCheck, Wordmark, formatNumber } from '../components/ui'
import { href } from '../router'

const SWATCHES = [
  ['--bg', 'Bakgrund'],
  ['--bg-raised', 'Upphöjd'],
  ['--line', 'Linje'],
  ['--text', 'Text'],
  ['--text-2', 'Text 2'],
  ['--text-3', 'Text 3'],
  ['--accent', 'Accent'],
] as const

interface DemoSet {
  kg: number
  reps: number
  done: boolean
}

export function Designsystem() {
  const [sets, setSets] = useState<DemoSet[]>([
    { kg: 80, reps: 8, done: true },
    { kg: 80, reps: 8, done: false },
    { kg: 80, reps: 7, done: false },
  ])
  const [pb, setPb] = useState(100.5)
  const [size, setSize] = useState<'s' | 'm'>('m')

  return (
    <>
      <a className="btn btn--ghost" href={href('installningar')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        <ArrowLeft size={18} aria-hidden /> Inställningar
      </a>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        Designsystem
      </h1>

      <Section title="Ordmärke">
        <Wordmark size={72} />
        <p className="small muted" style={{ marginTop: 'var(--s-2)' }}>
          Ordmärket följer textfärgen och fungerar i både mörkt och ljust tema.
        </p>
      </Section>

      <Section title="Färger">
        <div className="swatches">
          {SWATCHES.map(([v, name]) => (
            <div key={v}>
              <div className="swatch-chip" style={{ background: `var(${v})` }} />
              <div className="swatch-name">{name}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typografi">
        <div className="stack">
          <div className="big-number">
            82,5<span className="kpi-unit"> kg</span>
          </div>
          <div className="page-title">Pass B – Överkropp</div>
          <p>Brödtext i Barlow. Siffror i Barlow Condensed med tabulära siffror, så de inte hoppar i sidled när de ändras.</p>
          <p className="label">Etikett</p>
        </div>
      </Section>

      <Section title="KPI-rad">
        <div className="kpis">
          <Kpi label="Snitt 7 d" value="84,2" unit="kg" trend="down" sub="−0,6 kg/v" />
          <Kpi label="Veckomål" value="3/4" sub="pass" accent />
          <Kpi label="Streak" value="5" unit="v" sub="veckor i rad" />
        </div>
      </Section>

      <Section title="Set-loggning">
        <div className="rows" style={{ borderTop: '1px solid var(--line)' }}>
          {sets.map((s, i) => (
            <div key={i} className={s.done ? 'set-row set-row--done' : 'set-row'}>
              <span className="set-index">{i + 1}</span>
              <span>
                <span className="num">{formatNumber(s.kg, s.kg % 1 ? 1 : 0)}</span> <span className="kpi-unit">kg</span>
              </span>
              <span>
                <span className="num">{s.reps}</span> <span className="kpi-unit">reps</span>
              </span>
              <SetCheck
                checked={s.done}
                label={`Set ${i + 1} klart`}
                onChange={(v) => setSets((prev) => prev.map((x, j) => (j === i ? { ...x, done: v } : x)))}
              />
            </div>
          ))}
        </div>
        <p className="small" style={{ marginTop: 'var(--s-3)', color: 'var(--accent-text)', fontWeight: 600 }}>
          1 rep kvar till viktökning
        </p>
      </Section>

      <Section title="Personbästa">
        <div className="big-number pb-flash">
          <CountUp value={pb} decimals={1} /> <span className="kpi-unit">kg e1RM</span>
        </div>
        <button type="button" className="btn btn--secondary" style={{ marginTop: 'var(--s-4)' }} onClick={() => setPb((v) => v + 2.5)}>
          Simulera nytt personbästa
        </button>
      </Section>

      <Section title="Knappar och val">
        <div className="stack">
          <button type="button" className="btn btn--primary btn--block">
            Starta pass
          </button>
          <button type="button" className="btn btn--secondary btn--block">
            Byt övning
          </button>
          <Segmented
            label="Storlek"
            value={size}
            onChange={setSize}
            options={[
              { value: 's', label: 'Gym' },
              { value: 'm', label: 'Hemma' },
            ]}
          />
        </div>
      </Section>

      <Section title="Övningsmedia (platshållare)">
        <MediaPlaceholder name="Knäböj" muscles="Framsida lår · Säte" />
      </Section>
    </>
  )
}
