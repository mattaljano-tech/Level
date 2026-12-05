import { useEffect, useId, useRef } from 'react'

/**
 * Sifferhjul som på ett kodlås: ett rullbart hjul per siffra.
 * Snabbare än tangentbordet – man rullar från ett rimligt förval i stället för att skriva.
 * Varje hjul är en spinbutton för skärmläsare och tangentbord (pil upp/ned, PageUp/PageDown).
 */

const ITEM = 52 // px per siffra – måste stämma med --wheel-item i CSS

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function Wheel({
  digit,
  lo,
  hi,
  label,
  onChange,
  dimZero = false,
}: {
  digit: number
  lo: number
  hi: number
  label: string
  onChange: (d: number) => void
  /** Inledande nolla (082 kg) visas svagt */
  dimZero?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const settle = useRef<number | null>(null)
  const last = useRef(digit)
  const digits = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)

  // Första visningen, eller värdet ändrat utifrån (t.ex. förval): rulla dit utan animation.
  // Ändringar som kommer från hjulet självt rörs inte – då skulle det hoppa mitt i en rullning.
  const mounted = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (mounted.current && digit === last.current) return
    mounted.current = true
    last.current = digit
    el.scrollTop = (digit - lo) * ITEM
  }, [digit, lo])

  const commit = () => {
    const el = ref.current
    if (!el) return
    const d = Math.min(hi, Math.max(lo, lo + Math.round(el.scrollTop / ITEM)))
    if (d !== last.current) {
      last.current = d
      onChange(d)
    }
  }

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    // Lätt knäpp när en ny siffra passerar mitten
    const d = Math.min(hi, Math.max(lo, lo + Math.round(el.scrollTop / ITEM)))
    if (d !== last.current) {
      navigator.vibrate?.(4)
      last.current = d
      onChange(d)
    }
    if (settle.current) window.clearTimeout(settle.current)
    settle.current = window.setTimeout(commit, 120)
  }

  const go = (d: number) => {
    const v = Math.min(hi, Math.max(lo, d))
    ref.current?.scrollTo({ top: (v - lo) * ITEM, behavior: reducedMotion() ? 'auto' : 'smooth' })
    if (v !== last.current) {
      last.current = v
      onChange(v)
    }
  }

  return (
    <div
      ref={ref}
      className="wheel"
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={digit}
      aria-valuemin={lo}
      aria-valuemax={hi}
      onScroll={onScroll}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') go(digit + 1)
        else if (e.key === 'ArrowDown') go(digit - 1)
        else if (e.key === 'PageUp' || e.key === 'End') go(hi)
        else if (e.key === 'PageDown' || e.key === 'Home') go(lo)
        else if (/^[0-9]$/.test(e.key)) go(Number(e.key))
        else return
        e.preventDefault()
      }}
    >
      {digits.map((n) => (
        <button
          type="button"
          key={n}
          className={['wheel-item', n === digit && 'wheel-item--on', dimZero && n === 0 && 'wheel-item--dim'].filter(Boolean).join(' ')}
          tabIndex={-1}
          aria-hidden
          onClick={() => go(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

/** Delar upp ett tal i siffror: 82,5 med 3 heltalssiffror och 1 decimal → [0, 8, 2, 5] */
function toDigits(value: number, intDigits: number, decimals: number) {
  const n = Math.round(Math.abs(value) * 10 ** decimals)
  const s = String(n).padStart(intDigits + decimals, '0').slice(-(intDigits + decimals))
  return s.split('').map(Number)
}

function fromDigits(digits: number[], decimals: number) {
  return Number(digits.join('')) / 10 ** decimals
}

export function DigitWheel({
  label,
  value,
  onChange,
  min,
  max,
  unit,
  decimals = 0,
  error,
  hint,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  unit: string
  decimals?: 0 | 1
  error?: string | null
  hint?: string
}) {
  const id = useId()
  const intDigits = String(Math.floor(max)).length
  const digits = toDigits(value, intDigits, decimals)
  // Första hjulet visar bara siffror som går att använda – längd 1xx–2xx, inte 0xx
  const lead = { lo: Math.floor(min / 10 ** (intDigits - 1)), hi: Math.floor(max / 10 ** (intDigits - 1)) }

  const setDigit = (i: number, d: number) => {
    const next = [...digits]
    next[i] = d
    onChange(fromDigits(next, decimals))
  }

  const wheels = digits.map((d, i) => {
    const isLead = i === 0 && intDigits > 1
    const pos = i < intDigits ? `${i + 1}` : 'decimal'
    return (
      <Wheel
        key={i}
        digit={d}
        lo={isLead ? lead.lo : 0}
        hi={isLead ? lead.hi : 9}
        dimZero={isLead}
        label={`${label}, siffra ${pos}. Nu ${String(value).replace('.', ',')} ${unit}`}
        onChange={(v) => setDigit(i, v)}
      />
    )
  })

  return (
    <div className="field">
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="digitwheel" role="group" aria-labelledby={id}>
        <div className="digitwheel-band" aria-hidden />
        {wheels.slice(0, intDigits)}
        {decimals > 0 && (
          <span className="digitwheel-sep num" aria-hidden>
            ,
          </span>
        )}
        {wheels.slice(intDigits)}
        <span className="digitwheel-unit">{unit}</span>
      </div>
      {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  )
}
