import { formatNumber } from './ui'

/*
 * Små, handskrivna SVG-diagram för startsidan. Inga bibliotek.
 * Linjer 2 px, staplar med 2 px mellanrum och rundade toppar mot baslinjen.
 */

export interface XY {
  x: number
  y: number
}

/** Minikurva: punkter för enskilda vägningar, linje för 7-dagarsmedel */
export function Sparkline({
  line,
  dots = [],
  domainX,
  height = 64,
  label,
}: {
  line: XY[]
  dots?: XY[]
  domainX: [number, number]
  height?: number
  label: string
}) {
  const W = 300
  const H = height
  const pad = 6
  const ys = [...line, ...dots].map((p) => p.y)
  if (ys.length === 0) {
    return (
      <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label}: ingen data än`}>
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="spark-empty" vectorEffect="non-scaling-stroke" />
      </svg>
    )
  }
  let lo = Math.min(...ys)
  let hi = Math.max(...ys)
  if (hi - lo < 1) {
    const mid = (hi + lo) / 2
    lo = mid - 0.5
    hi = mid + 0.5
  }
  const [x0, x1] = domainX
  const sx = (x: number) => ((x - x0) / Math.max(1, x1 - x0)) * W
  const sy = (y: number) => pad + (1 - (y - lo) / (hi - lo)) * (H - pad * 2)
  const path = line.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ')
  const last = line[line.length - 1]

  return (
    <div className="spark-wrap" style={{ height: H }}>
      <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="spark-base" vectorEffect="non-scaling-stroke" />
        {line.length > 1 && <path d={path} className="spark-line" vectorEffect="non-scaling-stroke" pathLength={1} />}
      </svg>
      {/* Punkter som HTML så de förblir runda trots utsträckt SVG */}
      {dots.map((p, i) => (
        <span key={i} className="spark-dot" style={{ left: `${(sx(p.x) / W) * 100}%`, top: sy(p.y) }} />
      ))}
      {last && <span className="spark-dot spark-dot--last" style={{ left: `${(sx(last.x) / W) * 100}%`, top: sy(last.y) }} />}
    </div>
  )
}

/** Linje från startvikt till målvikt med markering för nuvarande snitt */
export function GoalTrack({ start, goal, current }: { start: number; goal: number; current: number | null }) {
  const span = start - goal
  const done = current == null || span === 0 ? 0 : Math.min(1, Math.max(0, (start - current) / span))
  const left = current == null ? null : Math.abs(current - goal)
  return (
    <div className="goal">
      <div className="goal-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} aria-label="Väg mot målvikt">
        <span className="goal-fill" style={{ width: `${done * 100}%` }} />
        <span className="goal-mark" style={{ left: `${done * 100}%` }} />
      </div>
      <div className="goal-legend">
        <span>
          Start <span className="num">{formatNumber(start, start % 1 ? 1 : 0)}</span>
        </span>
        <span className="goal-left">{left == null ? '' : <><span className="num">{formatNumber(left, 1)}</span> kg kvar</>}</span>
        <span>
          Mål <span className="num">{formatNumber(goal, goal % 1 ? 1 : 0)}</span>
        </span>
      </div>
    </div>
  )
}

/** Veckans pass som block: ett per pass i målet, fler läggs till om du kör extra */
export function WeekBlocks({ done, goal }: { done: number; goal: number }) {
  const n = Math.max(goal, done)
  return (
    <div className={done >= goal ? 'blocks blocks--met' : 'blocks'} role="img" aria-label={`${done} pass denna vecka`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i < done ? 'block block--on' : 'block'} style={{ ['--j' as string]: i }} />
      ))}
    </div>
  )
}

/**
 * Staplar per vecka. Höjd = pass i förhållande till målet.
 * Tränad vecka i textfärg, vecka där målet nåddes i accent (en bonus), lätt vecka streckad.
 */
export function WeekColumns({ weeks, goal, light = [] }: { weeks: { start: string; count: number }[]; goal: number; light?: string[] }) {
  return (
    <div className="cols" role="img" aria-label={`Pass per vecka de senaste ${weeks.length} veckorna`}>
      {weeks.map((w) => {
        const isLight = light.includes(w.start) && w.count === 0
        const h = isLight ? 0.5 : Math.min(1, w.count / goal)
        const cls = ['col', w.count > 0 && 'col--on', w.count >= goal && 'col--met', isLight && 'col--light'].filter(Boolean).join(' ')
        return (
          <span key={w.start} className="col-slot">
            <span className={cls} style={{ height: `${Math.max(h, 0.06) * 100}%`, ['--j' as string]: weeks.indexOf(w) }} />
          </span>
        )
      })}
    </div>
  )
}
