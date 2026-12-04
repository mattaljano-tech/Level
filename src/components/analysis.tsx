import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import { formatNumber } from './ui'

/*
 * Handskrivna SVG-diagram för Analys. Ritas i pixlar efter uppmätt bredd så att
 * linjer och text aldrig sträcks. Tryck eller dra över ett diagram för att se värden.
 */

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

function niceTicks(lo: number, hi: number, count = 3): number[] {
  const span = hi - lo || 1
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 1) ?? raw
  const start = Math.ceil(lo / step) * step
  const out: number[] = []
  for (let v = start; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

const fmt = (n: number, d: number) => formatNumber(n, d)

/* ---------- Linjediagram ---------- */

export interface LinePoint {
  x: number // dagindex eller tid
  y: number
  label: string // för tooltip, t.ex. datum
}

export function LineChart({
  line,
  dots = [],
  unit,
  decimals = 1,
  height = 180,
  xLabels,
  ariaLabel,
}: {
  line: LinePoint[]
  dots?: LinePoint[]
  unit: string
  decimals?: number
  height?: number
  xLabels: [string, string]
  ariaLabel: string
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = height
  const padL = 40
  const padR = 10
  const padT = 10
  const padB = 22

  const all = [...line, ...dots]
  if (all.length === 0) return <EmptyChart height={height} text="Inget här än – det fylls på när du loggar." />

  let lo = Math.min(...all.map((p) => p.y))
  let hi = Math.max(...all.map((p) => p.y))
  if (hi - lo < 1) {
    lo -= 0.5
    hi += 0.5
  }
  const pad = (hi - lo) * 0.08
  lo -= pad
  hi += pad
  const x0 = Math.min(...all.map((p) => p.x))
  const x1 = Math.max(...all.map((p) => p.x))
  const sx = (x: number) => padL + ((x - x0) / Math.max(1, x1 - x0)) * (W - padL - padR)
  const sy = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * (H - padT - padB)
  const ticks = niceTicks(lo, hi, 3)
  const path = line.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ')
  const target = line.length ? line : dots

  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left
    let best = 0
    let bd = Infinity
    target.forEach((p, i) => {
      const d = Math.abs(sx(p.x) - px)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    setHover(best)
  }

  const hp = hover != null ? target[hover] : null

  return (
    <div className="chart" ref={ref} onPointerDown={onMove} onPointerMove={(e) => e.buttons || e.pointerType === 'mouse' ? onMove(e) : undefined} onPointerLeave={() => setHover(null)}>
      <svg width={W} height={H} role="img" aria-label={ariaLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={sy(t)} y2={sy(t)} className="chart-grid" />
            <text x={padL - 6} y={sy(t) + 4} className="chart-tick" textAnchor="end">
              {fmt(t, t % 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {dots.map((p, i) => (
          <circle key={`d${i}`} cx={sx(p.x)} cy={sy(p.y)} r={2.5} className="chart-dot" />
        ))}
        {line.length > 1 && <path d={path} className="chart-line" />}
        {line.length === 1 && <circle cx={sx(line[0].x)} cy={sy(line[0].y)} r={4} className="chart-end" />}
        {line.length > 1 && <circle cx={sx(line[line.length - 1].x)} cy={sy(line[line.length - 1].y)} r={4} className="chart-end" />}
        {hp && (
          <g>
            <line x1={sx(hp.x)} x2={sx(hp.x)} y1={padT} y2={H - padB} className="chart-cross" />
            <circle cx={sx(hp.x)} cy={sy(hp.y)} r={5} className="chart-hover" />
          </g>
        )}
        <text x={padL} y={H - 6} className="chart-tick">
          {xLabels[0]}
        </text>
        <text x={W - padR} y={H - 6} className="chart-tick" textAnchor="end">
          {xLabels[1]}
        </text>
      </svg>
      {hp && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(sx(hp.x), 60), W - 60) }}>
          <span className="num">
            {fmt(hp.y, decimals)} {unit}
          </span>
          <span>{hp.label}</span>
        </div>
      )}
    </div>
  )
}

/* ---------- Stapeldiagram (stödjer negativa värden) ---------- */

export interface Bar {
  label: string
  value: number
  tip: string
  highlight?: boolean
}

export function BarChart({ bars, unit, decimals = 0, height = 150, band, ariaLabel, emptyText = 'Inget här än – det fylls på när du loggar.' }: { bars: Bar[]; unit: string; decimals?: number; height?: number; band?: [number, number]; ariaLabel: string; emptyText?: string }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  if (bars.length === 0 || bars.every((b) => b.value === 0)) return <EmptyChart height={height} text={emptyText} />
  const H = height
  const padL = 34
  const padR = 6
  const padT = 10
  const padB = 22
  let lo = Math.min(0, ...bars.map((b) => b.value), band?.[0] ?? 0)
  let hi = Math.max(0, ...bars.map((b) => b.value), band?.[1] ?? 0)
  if (hi - lo === 0) hi = 1
  const pad = (hi - lo) * 0.08
  hi += pad
  if (lo < 0) lo -= pad
  const sy = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * (H - padT - padB)
  const slot = (W - padL - padR) / bars.length
  const bw = Math.max(3, Math.min(28, slot - 2))
  const ticks = niceTicks(lo, hi, 3)
  const hb = hover != null ? bars[hover] : null

  return (
    <div className="chart" ref={ref} onPointerLeave={() => setHover(null)}>
      <svg width={W} height={H} role="img" aria-label={ariaLabel}>
        {band && <rect x={padL} width={W - padL - padR} y={sy(band[1])} height={Math.max(0, sy(band[0]) - sy(band[1]))} className="chart-band" />}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={sy(t)} y2={sy(t)} className={t === 0 ? 'chart-zero' : 'chart-grid'} />
            <text x={padL - 6} y={sy(t) + 4} className="chart-tick" textAnchor="end">
              {fmt(t, t % 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = padL + i * slot + (slot - bw) / 2
          const y0 = sy(0)
          const y1 = sy(b.value)
          const top = Math.min(y0, y1)
          const h = Math.max(b.value === 0 ? 0 : 1.5, Math.abs(y1 - y0))
          // 4 px rundning på dataänden, rak mot baslinjen
          const r = Math.min(4, bw / 2, h)
          const up = b.value >= 0
          const d = up
            ? `M${x} ${top + h} V${top + r} Q${x} ${top} ${x + r} ${top} H${x + bw - r} Q${x + bw} ${top} ${x + bw} ${top + r} V${top + h} Z`
            : `M${x} ${top} V${top + h - r} Q${x} ${top + h} ${x + r} ${top + h} H${x + bw - r} Q${x + bw} ${top + h} ${x + bw} ${top + h - r} V${top} Z`
          return (
            <g key={i}>
              <path d={d} className={b.highlight ? 'chart-bar chart-bar--hi' : hover === i ? 'chart-bar chart-bar--hover' : 'chart-bar'} />
              {/* Större träffyta än stapeln */}
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent" onPointerDown={() => setHover(i)} onPointerEnter={() => setHover(i)} />
            </g>
          )
        })}
        <text x={padL} y={H - 6} className="chart-tick">
          {bars[0].label}
        </text>
        <text x={W - padR} y={H - 6} className="chart-tick" textAnchor="end">
          {bars[bars.length - 1].label}
        </text>
      </svg>
      {hb && hover != null && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(padL + hover * slot + slot / 2, 60), W - 60) }}>
          <span className="num">
            {fmt(hb.value, decimals)} {unit}
          </span>
          <span>{hb.tip}</span>
        </div>
      )}
    </div>
  )
}

/* ---------- Rutnät (närvaro, volym per muskelgrupp) ---------- */

export interface HeatRow {
  label: string
  cells: { value: number; tip: string; muted?: boolean }[]
}

export function HeatGrid({ rows, colLabels, max, unit, ariaLabel }: { rows: HeatRow[]; colLabels: [string, string]; max: number; unit: string; ariaLabel: string }) {
  const [tip, setTip] = useState<string | null>(null)
  const cols = rows[0]?.cells.length ?? 0
  if (!cols) return <EmptyChart height={100} text="Inget här än – det fylls på när du loggar." />
  // Sekventiell skala i en ton: fem steg från linjefärg till textfärg
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / Math.max(1, max)) * 4)))
  return (
    <div className="heat" role="img" aria-label={ariaLabel}>
      <div className="heat-grid" style={{ gridTemplateColumns: `72px repeat(${cols}, 1fr)` }}>
        {rows.map((r) => (
          <div key={r.label} style={{ display: 'contents' }}>
            <span className="heat-label">{r.label}</span>
            {r.cells.map((c, i) => (
              <button
                key={i}
                type="button"
                className={`heat-cell heat-${level(c.value)}${c.muted ? ' heat-muted' : ''}`}
                aria-label={`${r.label}: ${c.tip}, ${formatNumber(c.value)} ${unit}`}
                onClick={() => setTip(`${r.label} · ${c.tip}: ${formatNumber(c.value)} ${unit}`)}
              />
            ))}
          </div>
        ))}
        <span />
        <span className="heat-axis" style={{ gridColumn: `2 / span ${cols}` }}>
          <span>{colLabels[0]}</span>
          <span>{colLabels[1]}</span>
        </span>
      </div>
      <p className="heat-tip small muted" aria-live="polite">
        {tip ?? 'Tryck på en ruta för att se värdet.'}
      </p>
    </div>
  )
}

function EmptyChart({ height, text }: { height: number; text: string }) {
  return (
    <div className="chart-empty" style={{ height }}>
      <span className="small muted">{text}</span>
    </div>
  )
}
