import { useMemo, useState } from 'react'
import { Row, Section, Segmented } from '../components/ui'
import { PROGRAM, type Muscle } from '../program'

const FILTERS: (Muscle | 'Alla')[] = ['Alla', 'Ben', 'Säte', 'Baksida lår', 'Bröst', 'Rygg', 'Axlar', 'Bål']

export function Ovningar() {
  const [filter, setFilter] = useState<Muscle | 'Alla'>('Alla')
  const [place, setPlace] = useState<'gym' | 'hemma'>('gym')

  const list = useMemo(() => {
    const all = PROGRAM.flatMap((p) => p.exercises.map((e) => ({ ...e, session: p.id })))
    return filter === 'Alla' ? all : all.filter((e) => e.muscle === filter)
  }, [filter])

  return (
    <>
      <div className="section-head">
        <h1 className="page-title">Övningar</h1>
        <Segmented
          label="Gym eller hemma"
          value={place}
          onChange={setPlace}
          options={[
            { value: 'gym', label: 'Gym' },
            { value: 'hemma', label: 'Hemma' },
          ]}
        />
      </div>

      <div className="chips" role="group" aria-label="Filtrera på muskelgrupp" style={{ marginTop: 'var(--s-3)' }}>
        {FILTERS.map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      <Section>
        <div className="rows">
          {list.map((e) => (
            <Row key={`${e.session}-${e.name}`} title={e.name} sub={`${e.muscle} · Pass ${e.session}`} end={<span className="row-num">{e.sets}×{e.reps}</span>} />
          ))}
        </div>
        {place === 'hemma' && (
          <p className="small muted" style={{ marginTop: 'var(--s-3)' }}>
            Hemmavarianter utifrån din utrustning läggs in i nästa version.
          </p>
        )}
      </Section>
    </>
  )
}
