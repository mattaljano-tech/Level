import { useMemo, useState } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { Row, Section, Segmented } from '../components/ui'
import { EXERCISE_LIST } from '../data/exercises'
import { MUSCLE_GROUPS, type MuscleGroup, type Place } from '../data/types'
import { canDoAtHome, usageOf } from '../logic/program'
import { useProfile } from '../profile'
import { href } from '../router'
import { plainOf } from '../data/plain'

export function Ovningar() {
  const profile = useProfile()
  const [filter, setFilter] = useState<MuscleGroup | 'Alla'>('Alla')
  const [place, setPlace] = useState<Place>('gym')

  const list = useMemo(() => {
    return EXERCISE_LIST.filter((ex) => {
      if (filter !== 'Alla' && ex.group !== filter) return false
      const uses = usageOf(ex.id)
      if (place === 'gym') return uses.some((u) => u.role !== 'hemma') || ex.home === null
      return canDoAtHome(ex, profile.equipment)
    }).sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  }, [filter, place, profile.equipment])

  return (
    <>
      <div className="section-head">
        <h1 className="page-title">Övningar</h1>
        <Segmented<Place>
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
        {(['Alla', ...MUSCLE_GROUPS] as const).map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      <Section>
        {place === 'hemma' && (
          <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>
            Visar det du kan göra med din utrustning. Ändra utrustning under Inställningar.
          </p>
        )}
        <div className="rows">
          {list.map((ex) => {
            const uses = usageOf(ex.id).filter((u) => (place === 'gym' ? u.role !== 'hemma' : u.role === 'hemma' || ex.home?.length === 0))
            const where = [...new Set(uses.map((u) => u.session.id))].map((s) => `Pass ${s}`).join(', ')
            return (
              <Row
                key={ex.id}
                href={href('ovningar', ex.id)}
                title={ex.name}
                sub={[plainOf(ex.id) ?? ex.group, where].filter(Boolean).join(' · ')}
                end={<CaretRight size={18} aria-hidden />}
              />
            )
          })}
        </div>
        {list.length === 0 && <p className="muted small">Inga övningar i den här gruppen.</p>}
      </Section>
    </>
  )
}
