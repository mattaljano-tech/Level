import { FOCUS_OPTIONS, type Focus } from '../data/types'

/** "Vad vill du prioritera?" – ett val i taget. Helhet är standard. */
export function FocusPicker({ value, onChange }: { value: Focus; onChange: (v: Focus) => void }) {
  const current = FOCUS_OPTIONS.find((o) => o.id === value) ?? FOCUS_OPTIONS[0]
  return (
    <>
      <div className="chips" role="radiogroup" aria-label="Fokus" style={{ marginInline: 0, paddingInline: 0, flexWrap: 'wrap' }}>
        {FOCUS_OPTIONS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-pressed={value === o.id} className="chip" onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="field-hint">{current.sub}</p>
    </>
  )
}
