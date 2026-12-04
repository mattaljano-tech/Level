import { useEffect, useRef, useState } from 'react'
import type { Exercise, Slot } from '../data/types'
import { db, type Daily } from '../db/db'
import type { Target } from '../logic/progression'
import { repLabel } from '../logic/program'
import { href } from '../router'
import { CheckRow } from './form'
import { MediaPlaceholder, formatNumber } from './ui'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)

export interface CarouselItem {
  slot: Slot
  exercise: Exercise
  target: Target
}

/** Övningskarusell – det enda på startsidan som sveps i sidled */
export function ExerciseCarousel({ items }: { items: CarouselItem[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => setIndex(Math.round(el.scrollLeft / el.clientWidth))
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const goTo = (i: number) => {
    const el = ref.current
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return (
    <div className="carousel-wrap">
      <div className="carousel" ref={ref} role="region" aria-roledescription="karusell" aria-label="Dagens övningar">
        {items.map(({ slot, exercise, target }, i) => (
          <article key={i} className="carousel-card" aria-roledescription="övning" aria-label={`${i + 1} av ${items.length}: ${exercise.name}`}>
            <a href={href('ovningar', exercise.id)} className="carousel-media">
              <MediaPlaceholder name={exercise.name} muscles={exercise.primary.join(' · ')} showName={false} />
            </a>
            <div className="carousel-body">
              <div className="carousel-head">
                <h3 className="carousel-name">{exercise.name}</h3>
                <span className="row-num">{repLabel(slot)}</span>
              </div>
              <dl className="carousel-stats">
                <div>
                  <dt className="label">Senast</dt>
                  <dd className="num">
                    {target.lastKg != null ? (
                      <>
                        {kg(target.lastKg)} <span className="kpi-unit">kg</span>
                        {target.lastReps.length > 0 && <span className="carousel-sets">{target.lastReps.join(' · ')} reps</span>}
                      </>
                    ) : target.lastReps.length ? (
                      <span className="carousel-reps">{target.lastReps.join(' · ')} reps</span>
                    ) : (
                      '–'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="label">Idag</dt>
                  <dd className={target.kind === 'increase' ? 'num carousel-today carousel-today--up' : 'num carousel-today'}>
                    {target.kg != null ? (
                      <>
                        {kg(target.kg)} <span className="kpi-unit">kg</span>
                      </>
                    ) : exercise.load === 'kroppsvikt' ? (
                      <span className="carousel-reps">Kroppsvikt</span>
                    ) : (
                      <span className="carousel-reps">Testa dig fram</span>
                    )}
                  </dd>
                </div>
              </dl>
              <p className={target.kind === 'increase' ? 'carousel-msg carousel-msg--up' : 'carousel-msg'}>{target.message}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="dots" role="tablist" aria-label="Välj övning">
        {items.map((it, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={it.exercise.name}
            className="dot"
            onClick={() => goTo(i)}
          >
            <span />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---------- Dagsform ---------- */

function Rating({ label, value, onChange, low, high }: { label: string; value: number | undefined; onChange: (v: number) => void; low: string; high: string }) {
  return (
    <div className="rating">
      <div className="rating-head">
        <span className="row-title">{label}</span>
        <span className="small muted">
          1 {low} · 5 {high}
        </span>
      </div>
      <div className="seg seg--block" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} className="num" onClick={() => onChange(n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

export function FormCheck({ date, daily }: { date: string; daily: Daily | undefined }) {
  const [sleep, setSleep] = useState<number | undefined>(daily?.sleep)
  const [energy, setEnergy] = useState<number | undefined>(daily?.energy)

  const save = async (patch: Partial<Daily>) => {
    const cur = (await db.daily.get(date)) ?? { date }
    await db.daily.put({ ...cur, ...patch })
  }

  return (
    <div className="stack">
      <Rating label="Sömn i natt" value={sleep} low="dåligt" high="toppen" onChange={(v) => { setSleep(v); if (energy != null) save({ sleep: v, energy }) }} />
      <Rating label="Energi just nu" value={energy} low="slut" high="pigg" onChange={(v) => { setEnergy(v); if (sleep != null) save({ sleep, energy: v }) }} />
    </div>
  )
}

/* ---------- Protein ---------- */

export function ProteinCheck({ date, daily, range }: { date: string; daily: Daily | undefined; range: [number, number] }) {
  return (
    <div className="rows">
      <CheckRow
        label="Proteinmål nått idag"
        sub={`${range[0]}–${range[1]} g protein`}
        checked={!!daily?.protein}
        onChange={async (on) => {
          const cur = (await db.daily.get(date)) ?? { date }
          await db.daily.put({ ...cur, protein: on })
        }}
      />
    </div>
  )
}
