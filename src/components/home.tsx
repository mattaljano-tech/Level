import { useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { Exercise, Slot } from '../data/types'
import { db, type Daily } from '../db/db'
import type { Overrides, Target } from '../logic/progression'
import { repLabel } from '../logic/program'
import { href } from '../router'
import { CheckRow, parseNum } from './form'
import { MediaPlaceholder, formatNumber } from './ui'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)

export interface CarouselItem {
  slot: Slot
  exercise: Exercise
  target: Target
  /** Viktsteg för − / + */
  step: number
}

/** Sparar en egen vikt för övningen. null = återgå till appens förslag. */
export async function setWeightOverride(exerciseId: string, kgValue: number | null) {
  const cur = ((await db.kv.get('weightOverrides'))?.value as Overrides | undefined) ?? {}
  const next = { ...cur }
  if (kgValue == null) delete next[exerciseId]
  else next[exerciseId] = { kg: kgValue, at: Date.now() }
  await db.kv.put({ key: 'weightOverrides', value: next })
}

/** − / + och sifferfält för dagens vikt direkt på kortet */
function WeightEditor({ exerciseId, value, step, manual, onClose }: { exerciseId: string; value: number; step: number; manual: boolean; onClose: () => void }) {
  const [v, setV] = useState(value)
  const [text, setText] = useState(kg(value))
  const set = (n: number) => {
    const r = Math.max(0, Math.round(n * 100) / 100)
    setV(r)
    setText(kg(r))
  }
  return (
    <div className="wedit" onPointerDown={(e) => e.stopPropagation()}>
      <div className="wedit-row">
        <button type="button" className="wedit-step" aria-label={`Minska ${kg(step)} kg`} onClick={() => set(v - step)}>
          −
        </button>
        <label className="wedit-field">
          <span className="sr-only">Vikt idag</span>
          <input
            className="input input--num num"
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              const n = parseNum(e.target.value)
              if (n != null) setV(n)
            }}
          />
          <span className="num-input-unit">kg</span>
        </label>
        <button type="button" className="wedit-step" aria-label={`Öka ${kg(step)} kg`} onClick={() => set(v + step)}>
          +
        </button>
      </div>
      <div className="wedit-actions">
        {manual ? (
          <button type="button" className="link-btn" onClick={() => setWeightOverride(exerciseId, null).then(onClose)}>
            Använd appens förslag
          </button>
        ) : (
          <button type="button" className="link-btn" onClick={onClose}>
            Avbryt
          </button>
        )}
        <button type="button" className="btn btn--primary deck-done-btn" onClick={() => setWeightOverride(exerciseId, v).then(onClose)}>
          Spara
        </button>
      </div>
    </div>
  )
}

/** Innehållet i ett övningskort */
function ExerciseCard({ slot, exercise, target, step, index, total, interactive = false }: CarouselItem & { index: number; total: number; interactive?: boolean }) {
  const [editing, setEditing] = useState(false)
  const editable = interactive && target.kg != null && exercise.load !== 'kroppsvikt'
  return (
    <>
      <div className="deck-media">
        <MediaPlaceholder name={exercise.name} muscles={exercise.primary.join(' · ')} showName={false} />
        <span className="deck-count num">
          {index + 1}/{total}
        </span>
      </div>
      <div className="carousel-body">
        <div className="carousel-head">
          <a className="carousel-name" href={href('ovningar', exercise.id)} draggable={false}>
            {exercise.name}
          </a>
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
              {editable ? (
                <button type="button" className="today-btn" onPointerDown={(e) => e.stopPropagation()} onClick={() => setEditing(true)} aria-label={`Ändra vikt, nu ${kg(target.kg!)} kg`}>
                  {kg(target.kg!)} <span className="kpi-unit">kg</span>
                  <span className="today-edit">Ändra</span>
                </button>
              ) : target.kg != null ? (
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
        {editing && target.kg != null ? (
          <WeightEditor exerciseId={exercise.id} value={target.kg} step={step} manual={target.kind === 'manual'} onClose={() => setEditing(false)} />
        ) : (
          <p className={target.kind === 'increase' ? 'carousel-msg carousel-msg--up' : 'carousel-msg'}>{target.message}</p>
        )}
      </div>
    </>
  )
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Kortlek med dagens övningar. Svep vänster när övningen är klar så kommer nästa,
 * svep höger för att backa. Vertikal scroll fungerar som vanligt på kortet.
 */
export function SwipeDeck({ items, done, onDone, onUndo }: { items: CarouselItem[]; done: number; onDone: () => void; onUndo: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x0: number; y0: number; dx: number; axis: 'x' | 'y' | null; t0: number } | null>(null)
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [entering, setEntering] = useState(false)

  const current = done < items.length ? items[done] : null
  const next = done + 1 < items.length ? items[done + 1] : null

  const complete = () => {
    if (leaving) return
    if (reducedMotion()) {
      setDx(0)
      onDone()
      return
    }
    setLeaving(true)
    setDx(-window.innerWidth * 1.2)
    window.setTimeout(() => {
      setLeaving(false)
      setDx(0)
      onDone()
    }, 260)
  }

  const back = () => {
    if (done === 0) return
    setDx(0)
    onUndo()
    if (!reducedMotion()) {
      setEntering(true)
      window.setTimeout(() => setEntering(false), 280)
    }
  }

  const onPointerDown = (e: RPointerEvent) => {
    if (leaving || e.button !== 0) return
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, axis: null, t0: performance.now() }
  }

  const onPointerMove = (e: RPointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const mx = e.clientX - d.x0
    const my = e.clientY - d.y0
    if (!d.axis) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return
      d.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
      if (d.axis === 'x') cardRef.current?.setPointerCapture(e.pointerId)
    }
    if (d.axis !== 'x') return
    // Vänster följer fingret (klar). Höger backar – med motstånd om det inte finns något att backa till.
    d.dx = mx < 0 ? mx : done > 0 ? mx * 0.6 : mx * 0.2
    setDx(d.dx)
  }

  const onPointerUp = (e: RPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.id !== e.pointerId || d.axis !== 'x') return
    const w = cardRef.current?.offsetWidth ?? 320
    const velocity = d.dx / Math.max(1, performance.now() - d.t0)
    if (d.dx < -w * 0.33 || (d.dx < -40 && velocity < -0.6)) complete()
    else if (done > 0 && (d.dx > w * 0.25 || (d.dx > 30 && velocity > 0.6))) back()
    else setDx(0)
  }

  if (!current) {
    return (
      <div className="deck-done">
        <p className="deck-done-title">Alla övningar klara</p>
        <p className="small muted">Avsluta med finishern, 6–8 minuter. Bra jobbat idag.</p>
        <button type="button" className="link-btn" onClick={onUndo}>
          Tillbaka till sista övningen
        </button>
      </div>
    )
  }

  const progress = Math.min(1, Math.max(0, -dx / 140))
  const dragging = drag.current?.axis === 'x'

  return (
    <div className="deck">
      <div className="deck-stack">
        {next && (
          <div className="deck-card deck-card--next" aria-hidden style={{ transform: `translateY(${10 - progress * 10}px) scale(${0.95 + progress * 0.05})` }}>
            <ExerciseCard {...next} index={done + 1} total={items.length} />
          </div>
        )}
        <div
          ref={cardRef}
          className={['deck-card', dragging && 'deck-card--drag', entering && 'deck-card--enter'].filter(Boolean).join(' ')}
          style={{ transform: `translateX(${dx}px) rotate(${dx / 28}deg)` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-label={`Övning ${done + 1} av ${items.length}: ${current.exercise.name}`}
        >
          <span className="deck-stamp" style={{ opacity: progress }} aria-hidden>
            Klar
          </span>
          <ExerciseCard key={current.exercise.id} {...current} index={done} total={items.length} interactive />
        </div>
      </div>
      <div className="deck-actions">
        <span className="small muted">{done === 0 ? 'Svep vänster när du är klar' : 'Vänster: klar · höger: backa'}</span>
        <button type="button" className="btn btn--secondary deck-done-btn" onClick={complete}>
          Klar
        </button>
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
