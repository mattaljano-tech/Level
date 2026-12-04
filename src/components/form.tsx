import { useEffect, useId, useState, type ReactNode } from 'react'
import { formatNumber } from './ui'

/** Tolkar svensk inmatning: "82,5" och "82.5" */
export function parseNum(s: string): number | null {
  const t = s.replace(/\s/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function Field({ label, hint, error, children, htmlFor, hideLabel = false }: { label: string; hint?: string; error?: string | null; children: ReactNode; htmlFor?: string; hideLabel?: boolean }) {
  return (
    <div className="field">
      <label className={hideLabel ? 'sr-only' : 'field-label'} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  )
}

export function TextInput({ label, value, onChange, hint, error, autoComplete }: { label: string; value: string; onChange: (v: string) => void; hint?: string; error?: string | null; autoComplete?: string }) {
  const id = useId()
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <input id={id} className="input" type="text" value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

/**
 * Sifferfält med stor kondenserad siffra. Håller egen textstate så att
 * "82," går att skriva utan att hoppa.
 */
export function NumberInput({
  label,
  value,
  onChange,
  unit,
  hint,
  error,
  decimals = 1,
  placeholder,
  hideLabel = false,
}: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  unit?: string
  hint?: string
  error?: string | null
  decimals?: number
  placeholder?: string
  hideLabel?: boolean
}) {
  const id = useId()
  const [text, setText] = useState(value == null ? '' : formatNumber(value, value % 1 ? decimals : 0))

  useEffect(() => {
    const parsed = parseNum(text)
    if (parsed !== value) setText(value == null ? '' : formatNumber(value, value % 1 ? decimals : 0))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <Field label={label} hint={hint} error={error} htmlFor={id} hideLabel={hideLabel}>
      <div className="num-input">
        <input
          id={id}
          className="input input--num num"
          type="text"
          inputMode="decimal"
          enterKeyHint="next"
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onChange(parseNum(e.target.value))
          }}
        />
        {unit && <span className="num-input-unit">{unit}</span>}
      </div>
    </Field>
  )
}

export function CheckRow({ label, sub, checked, onChange, children }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="check-row">
      <button type="button" className="check-row-btn" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)}>
        <span className="check-box" aria-hidden>
          <svg viewBox="0 0 24 24">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <span>
          <span className="row-title">{label}</span>
          {sub && <span className="row-sub" style={{ display: 'block' }}>{sub}</span>}
        </span>
      </button>
      {checked && children && <div className="check-row-extra">{children}</div>}
    </div>
  )
}
