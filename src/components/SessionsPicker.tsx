import { SESSIONS_OPTIONS, type SessionsPerWeek } from '../data/types'
import { Segmented } from './ui'

export function SessionsPicker({ value, onChange }: { value: SessionsPerWeek; onChange: (v: SessionsPerWeek) => void }) {
  return (
    <Segmented<string>
      block
      label="Pass per vecka"
      value={String(value)}
      onChange={(v) => onChange(Number(v) as SessionsPerWeek)}
      options={SESSIONS_OPTIONS.map((n) => ({ value: String(n), label: `${n} pass` }))}
    />
  )
}
