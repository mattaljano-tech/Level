import { ArrowLeft } from '@phosphor-icons/react'
import { MediaPlaceholder, Row, Section, formatNumber } from '../components/ui'
import { EXERCISES } from '../data/exercises'
import { EQUIPMENT_LABEL } from '../data/types'
import { canDoAtHome, repLabel, usageOf } from '../logic/program'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import type { Overrides } from '../logic/progression'
import { useProfile } from '../profile'
import { exerciseMedia } from '../data/media'
import { ExerciseVideo } from '../components/media'
import { href } from '../router'

const ROLE_LABEL = { gym: 'Gym', byte: 'Byte', hemma: 'Hemma' }

export function OvningDetalj({ id }: { id: string }) {
  const profile = useProfile()
  const ex = EXERCISES[id]
  const overrides = (useLive(() => db.kv.get('weightOverrides'), [])?.value as Overrides | undefined) ?? {}

  if (!ex) {
    return (
      <>
        <BackLink />
        <p className="muted" style={{ marginTop: 'var(--s-4)' }}>
          Övningen finns inte.
        </p>
      </>
    )
  }

  const media = exerciseMedia(ex.id, profile.sex)
  const uses = usageOf(ex.id)
  const own = overrides[ex.id]?.kg
  const start = profile.startWeights?.[ex.id]
  const homeNote =
    ex.home === null
      ? 'Kräver gym'
      : ex.home.length === 0
        ? 'Går att göra hemma utan utrustning'
        : `Hemma med ${ex.home.map((e) => EQUIPMENT_LABEL[e].toLowerCase()).join(' och ')}`
  const related = [...new Set(uses.flatMap((u) => [u.slot.exercise, ...u.slot.swaps, ...u.slot.home]))].filter((x) => x !== ex.id)

  return (
    <>
      <BackLink />
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        {ex.name}
      </h1>
      <div className="ex-meta">
        <span>{ex.primary.join(', ')}</span>
        <span>{homeNote}</span>
        {own != null ? (
          <span>Din vikt {formatNumber(own, own % 1 ? 1 : 0)} kg</span>
        ) : (
          start != null && <span>Startvikt {formatNumber(start, start % 1 ? 1 : 0)} kg</span>
        )}
      </div>

      <div style={{ marginTop: 'var(--s-4)' }}>
        {media ? <ExerciseVideo media={media} name={ex.name} /> : <MediaPlaceholder name={ex.name} muscles={ex.primary.join(' · ')} />}
      </div>

      <Section title="Utgångsläge">
        <p>{ex.setup}</p>
      </Section>

      <Section title="Utförande">
        <ol className="steps">
          {ex.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </Section>

      <Section title="Vanliga fel">
        <ul className="bullets">
          {ex.faults.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      </Section>

      <Section title="Andning">
        <p>{ex.breathing}</p>
      </Section>

      <Section title="Muskler">
        <p>
          <strong>Främst:</strong> {ex.primary.join(', ')}
        </p>
        {ex.secondary.length > 0 && (
          <p className="muted" style={{ marginTop: 'var(--s-1)' }}>
            Även: {ex.secondary.join(', ')}
          </p>
        )}
      </Section>

      {uses.length > 0 && (
        <Section title="I programmet">
          <div className="rows">
            {uses.map((u, i) => (
              <Row
                key={i}
                title={`Pass ${u.session.id} – ${u.session.title}`}
                sub={ROLE_LABEL[u.role]}
                end={<span className="row-num">{repLabel(u.slot)}</span>}
              />
            ))}
          </div>
        </Section>
      )}

      {related.length > 0 && (
        <Section title="Varianter och alternativ">
          <div className="rows">
            {related.map((rid) => {
              const r = EXERCISES[rid]
              if (!r) return null
              const home = r.home !== null && canDoAtHome(r, profile.equipment)
              return <Row key={rid} href={href('ovningar', rid)} title={r.name} sub={home ? 'Går att göra hemma' : r.home === null ? 'Gym' : 'Kräver utrustning du inte har'} />
            })}
          </div>
        </Section>
      )}
    </>
  )
}

function BackLink() {
  return (
    <a className="btn btn--ghost" href={href('ovningar')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
      <ArrowLeft size={18} aria-hidden /> Övningar
    </a>
  )
}
