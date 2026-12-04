import { useState } from 'react'
import { Empty, Section, Segmented } from '../components/ui'

type Period = '4v' | '12v' | 'allt'

export function Analys() {
  const [period, setPeriod] = useState<Period>('12v')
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
      <Section>
        <Empty title="Ingen data ännu">
          <p className="muted small">Viktkurva, styrkeutveckling och närvaro visas när du har loggat vikt och pass.</p>
        </Empty>
      </Section>
    </>
  )
}
