import { useState } from 'react'
import { Kpi, Row, Section, Segmented, Wordmark } from '../components/ui'
import { PROGRAM } from '../program'

type Place = 'gym' | 'hemma'

export function Hem() {
  const [place, setPlace] = useState<Place>('gym')
  // Före onboarding (milstolpe 2) står pass A på tur.
  const next = PROGRAM[0]

  return (
    <>
      <div className="topline">
        <span>
          <strong className="num">Dag 1</strong> · Vecka 1
        </span>
        <Wordmark size={15} />
      </div>

      <div className="kpis" style={{ marginTop: 'var(--s-3)' }}>
        <Kpi label="Snitt 7 d" value="–" unit="kg" sub="Ingen vägning" />
        <Kpi label="Veckomål" value="0/4" sub="pass" />
        <Kpi label="Streak" value="0" unit="v" sub="veckor i rad" />
      </div>

      <Section
        title="Dagens pass"
        action={
          <Segmented<Place>
            label="Var tränar du?"
            value={place}
            onChange={setPlace}
            options={[
              { value: 'gym', label: 'Gym' },
              { value: 'hemma', label: 'Hemma' },
            ]}
          />
        }
      >
        <h1 className="page-title">
          Pass {next.id} – {next.title}
        </h1>
        <div className="rows" style={{ marginTop: 'var(--s-4)' }}>
          {next.exercises.map((e) => (
            <Row key={e.name} title={e.name} sub={e.muscle} end={<span className="row-num">{e.sets}×{e.reps}</span>} />
          ))}
        </div>
        <div style={{ marginTop: 'var(--s-5)' }}>
          <button type="button" className="btn btn--primary btn--block" disabled>
            Starta pass
          </button>
          <p className="small muted" style={{ marginTop: 'var(--s-2)', textAlign: 'center' }}>
            Passloggningen kopplas in i en kommande version.
          </p>
        </div>
      </Section>
    </>
  )
}
