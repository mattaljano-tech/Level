import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@phosphor-icons/react'
import { LOGO_PATH, LOGO_VIEWBOX } from './logo-path'

/* ---------- Ordmärke ---------- */

/** Ordmärket LEVEL. `size` = höjd i px. Färgen följer textfärgen. */
export function Wordmark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg className={className ? `wordmark ${className}` : 'wordmark'} viewBox={LOGO_VIEWBOX} height={size} role="img" aria-label="LEVEL">
      <path fill="currentColor" fillRule="evenodd" d={LOGO_PATH} />
    </svg>
  )
}

/* ---------- Segmentväljare ---------- */

interface SegOption<T extends string> {
  value: T
  label: string
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  block = false,
}: {
  label: string
  options: SegOption<T>[]
  value: T
  onChange: (v: T) => void
  block?: boolean
}) {
  return (
    <div className={block ? 'seg seg--block' : 'seg'} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Sektion ---------- */

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      {(title || action) && (
        <div className="section-head">
          {title && <h2 className="label">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/* ---------- KPI ---------- */

export type Trend = 'down' | 'up' | 'flat'

const TREND_ICON = { down: ArrowDownRight, up: ArrowUpRight, flat: ArrowRight }
const TREND_LABEL = { down: 'nedåt', up: 'uppåt', flat: 'oförändrad' }

export function Kpi({
  label,
  value,
  unit,
  sub,
  trend,
  accent = false,
}: {
  label: string
  value: string
  unit?: string
  sub?: string
  trend?: Trend
  accent?: boolean
}) {
  const TrendIcon = trend ? TREND_ICON[trend] : null
  return (
    <div className={accent ? 'kpi kpi--accent' : 'kpi'}>
      <div className="label">{label}</div>
      <div className="kpi-value">
        {value}
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      {(sub || TrendIcon) && (
        <div className="kpi-sub">
          {TrendIcon && trend && <TrendIcon size={14} aria-label={`Trend ${TREND_LABEL[trend]}`} />}
          {sub && <span className="num">{sub}</span>}
        </div>
      )}
    </div>
  )
}

/* ---------- Listrad ---------- */

export function Row({
  title,
  sub,
  end,
  onClick,
  href,
}: {
  title: string
  sub?: string
  end?: ReactNode
  onClick?: () => void
  href?: string
}) {
  const content = (
    <>
      <span className="row-main">
        <span className="row-title">{title}</span>
        {sub && <span className="row-sub" style={{ display: 'block' }}>{sub}</span>}
      </span>
      {end && <span className="row-end">{end}</span>}
    </>
  )
  if (href)
    return (
      <a className="row" href={href} onClick={onClick}>
        {content}
      </a>
    )
  if (onClick)
    return (
      <button type="button" className="row" onClick={onClick}>
        {content}
      </button>
    )
  return <div className="row">{content}</div>
}

/* ---------- Set-bock ---------- */

export function SetCheck({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span className="check-box">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </button>
  )
}

/* ---------- Siffra som tickar upp (personbästa) ---------- */

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function CountUp({
  value,
  decimals = 0,
  duration = 650,
  className,
  from: start,
}: {
  value: number
  decimals?: number
  duration?: number
  className?: string
  /** Startvärde för uppräkningen vid första visningen */
  from?: number
}) {
  const [shown, setShown] = useState(start ?? value)
  const from = useRef(start ?? value)

  useEffect(() => {
    const start = from.current
    from.current = value
    if (start === value || prefersReducedMotion()) {
      setShown(value)
      return
    }
    // Tidsstämpelbaserad – stämmer även om fliken strypts i bakgrunden
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setShown(start + (value - start) * eased)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return <span className={className}>{formatNumber(shown, decimals)}</span>
}

/* ---------- Platshållare för övningsmedia ---------- */

export function MediaPlaceholder({ name, muscles, showName = true }: { name: string; muscles: string; showName?: boolean }) {
  return (
    <div className="media-ph" role="img" aria-label={`${name}, bild kommer senare`}>
      <span className="label">{muscles}</span>
      {showName && <span className="media-ph-name">{name}</span>}
    </div>
  )
}

/* ---------- Tomt läge ---------- */

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  )
}

/* ---------- Format ---------- */

const nfCache = new Map<number, Intl.NumberFormat>()

/** Svensk decimalkomma: 82,5 */
export function formatNumber(n: number, decimals = 0) {
  let nf = nfCache.get(decimals)
  if (!nf) {
    nf = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    nfCache.set(decimals, nf)
  }
  return nf.format(n)
}
