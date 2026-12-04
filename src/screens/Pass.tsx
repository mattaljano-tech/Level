import { Empty, Section } from '../components/ui'

export function Pass() {
  return (
    <>
      <h1 className="page-title">Pass</h1>
      <Section>
        <Empty title="Inget pass pågår">
          <p className="muted small">Här loggar du vikt, reps och RIR per set, med vilotimer och uppvärmning uträknad.</p>
          <p className="muted small">Konditionspass loggas också här.</p>
        </Empty>
      </Section>
    </>
  )
}
