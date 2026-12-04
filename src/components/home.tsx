import { useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CaretLeft } from '@phosphor-icons/react'
import { db, type Daily, type SetLog } from '../db/db'
import type { Overrides } from '../logic/progression'
import { repLabel } from '../logic/program'
import type { PbResult, PlannedValues, TrainItem } from '../logic/training'
import { href } from '../router'
import { CheckRow, parseNum } from './form'
import { formatNumber } from './ui'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)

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

/* ---------- Övningskortet ---------- */

interface CardProps {
  item: TrainItem
  total: number
  logged: (SetLog | undefined)[]
  pb: PbResult | null
  interactive: boolean
  onTapSet: (i: number) => void
  onEditSet: (i: number, patch: Partial<PlannedValues>) => void
  onRemoveSet: (i: number) => void
}

function ExerciseCard({ item, total, logged, pb, interactive, onTapSet, onEditSet, onRemoveSet }: CardProps) {
  const { slot, exercise, target, step, warmups, planned, bodyweight, index } = item
  const [editingWeight, setEditingWeight] = useState(false)
  const [editingSet, setEditingSet] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const canEditWeight = interactive && !bodyweight && target.kg != null
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  const reps = slot.repMin === slot.repMax ? `${slot.repMin}` : `${slot.repMin}–${slot.repMax}`
  const per = slot.unit === 'reps/ben' ? ' per ben' : slot.unit === 'reps/sida' ? ' per sida' : ''

  return (
    <>
      <div className="card-head">
        <div className="card-title">
          <span className="label">
            Övning {index + 1} av {total}
          </span>
          <a className="carousel-name" href={href('ovningar', exercise.id)} draggable={false}>
            {exercise.name}
          </a>
        </div>
        {/* Liten bild i hörnet – byts mot riktig bild/animation när den finns */}
        <a className="card-thumb" href={href('ovningar', exercise.id)} draggable={false} aria-label={`${exercise.name}, visa övningen`}>
          <span className="card-thumb-ph" aria-hidden>
            {exercise.name.slice(0, 1)}
          </span>
        </a>
      </div>

      <div className="carousel-body">
        {/* Bara det som behövs: vikt och hur många set */}
        <div className={target.kind === 'increase' ? 'card-hero card-hero--up' : 'card-hero'}>
          <div className="card-hero-kg">
            <span className="label">Vikt</span>
            {canEditWeight ? (
              <button type="button" className="hero-kg num" onPointerDown={stop} onClick={() => setEditingWeight(true)} aria-label={`Ändra vikt, nu ${kg(target.kg!)} kg`}>
                {kg(target.kg!)}
                <span className="hero-unit">kg</span>
              </button>
            ) : (
              <span className="hero-kg num">
                {bodyweight ? <span className="hero-word">Kroppsvikt</span> : target.kg != null ? kg(target.kg) : <span className="hero-word">Testa</span>}
                {!bodyweight && target.kg != null && <span className="hero-unit">kg</span>}
              </span>
            )}
          </div>
          <div className="card-hero-sets">
            <span className="hero-sets num">{slot.sets} set</span>
            <span className="hero-last">
              {reps} lyft per set{per}
            </span>
          </div>
        </div>

        {editingWeight && target.kg != null && (
          <WeightEditor exerciseId={exercise.id} value={target.kg} step={step} manual={target.kind === 'manual'} onClose={() => setEditingWeight(false)} />
        )}

        <p className="set-help">Tryck på ett set när du har gjort det</p>
        <div className="setdots" role="group" aria-label="Set">
          {planned.map((p, i) => {
            const l = logged[i]
            const r = l?.reps ?? p.reps
            return (
              <button
                key={i}
                type="button"
                className={['setdot', l && 'setdot--done', editingSet === i && 'setdot--edit'].filter(Boolean).join(' ')}
                disabled={!interactive}
                onPointerDown={stop}
                onClick={() => (l ? setEditingSet(editingSet === i ? null : i) : onTapSet(i))}
                aria-label={l ? `Set ${i + 1}: ${r} lyft gjort, tryck för att ändra` : `Set ${i + 1}, tryck när det är gjort`}
              >
                <span className="setdot-reps num">{l ? '✓' : i + 1}</span>
                {l && <span className="setdot-sub">{r} lyft</span>}
              </button>
            )
          })}
        </div>

        {editingSet != null && logged[editingSet] && (
          <div className="setedit" onPointerDown={stop}>
            <span className="small muted">Set {editingSet + 1} – hur många lyft blev det?</span>
            <div className="setedit-row">
              <button type="button" className="wedit-step" aria-label="Ett lyft färre" onClick={() => onEditSet(editingSet, { reps: Math.max(0, logged[editingSet]!.reps - 1) })}>
                −
              </button>
              <span className="setedit-val num">
                {logged[editingSet]!.reps} <span className="kpi-unit">lyft</span>
              </span>
              <button type="button" className="wedit-step" aria-label="Ett lyft till" onClick={() => onEditSet(editingSet, { reps: logged[editingSet]!.reps + 1 })}>
                +
              </button>
            </div>
            <div className="wedit-actions">
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  onRemoveSet(editingSet)
                  setEditingSet(null)
                }}
              >
                Ta bort set
              </button>
              <button type="button" className="btn btn--secondary deck-done-btn" onClick={() => setEditingSet(null)}>
                Klar
              </button>
            </div>
          </div>
        )}

        {pb && (
          <div className="pb" role="status">
            <span className="label">Nytt personbästa</span>
            <div className="pb-row">
              <span className="pb-main num">
                {kg(pb.kg)} kg × {pb.reps}
              </span>
            </div>
          </div>
        )}

        {interactive && (
          <button type="button" className="link-btn more-btn" onPointerDown={stop} onClick={() => setMore((m) => !m)} aria-expanded={more}>
            {more ? 'Visa mindre' : 'Mer om övningen'}
          </button>
        )}
        {more && (
          <div className="card-more" onPointerDown={stop}>
            {warmups.length > 0 && (
              <p>
                <strong>Värm upp först:</strong> {warmups.map((w) => `${kg(w.kg)} kg × ${w.reps}`).join(', ')}
              </p>
            )}
            <p>
              <strong>Förra gången:</strong>{' '}
              {target.lastReps.length ? `${target.lastKg != null && !bodyweight ? `${kg(target.lastKg)} kg, ` : ''}${target.lastReps.join(' · ')} lyft` : 'första gången du gör den här övningen'}
            </p>
            <p>
              <strong>Om vikten:</strong> {target.message}
            </p>
            <p>
              <strong>Tränar:</strong> {exercise.primary.join(', ').toLowerCase()}
            </p>
            {canEditWeight && (
              <button type="button" className="link-btn" onClick={() => setEditingWeight(true)}>
                Ändra vikt
              </button>
            )}
            <a className="link-btn" href={href('ovningar', exercise.id)} style={{ marginLeft: 'var(--s-4)' }}>
              Så gör du övningen
            </a>
          </div>
        )}
      </div>
    </>
  )
}

/** Visas en gång: mörk ruta med en hand som visar hur man sveper */
export function SwipeTutorial({ onDone }: { onDone: () => void }) {
  // Portal till body: inglidningsanimationer på startsidan får inte bli dess ram
  return createPortal(
    <div className="tutorial" role="dialog" aria-modal="true" aria-label="Så använder du korten">
      <svg className="tutorial-hand" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M26 34V14a5 5 0 0 1 10 0v16l12 3a6 6 0 0 1 4.5 7l-2.5 12a8 8 0 0 1-8 6H31a8 8 0 0 1-6.4-3.2L14 40a4.5 4.5 0 0 1 7-5.6z" fill="#EDEBE7" stroke="#111214" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <p className="tutorial-title">
        Svep åt vänster
        <br />
        när övningen är klar
      </p>
      <p className="tutorial-text">
        Tryck på ett set när du har gjort det.
        <br />
        Glömmer du – svep ändå, så räknas alla set.
      </p>
      <button type="button" className="btn btn--primary" onClick={onDone}>
        Uppfattat
      </button>
    </div>,
    document.body,
  )
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Kortlek med dagens övningar. Svep vänster när övningen är klar, höger för att backa.
 * Vertikal scroll fungerar som vanligt på kortet.
 */
export function SwipeDeck({
  items,
  index,
  loggedFor,
  pbFor,
  onDone,
  onBack,
  onTapSet,
  onEditSet,
  onRemoveSet,
  finale,
  showNext = true,
}: {
  showNext?: boolean
  items: TrainItem[]
  index: number
  loggedFor: (item: TrainItem) => (SetLog | undefined)[]
  pbFor: (item: TrainItem) => PbResult | null
  onDone: (item: TrainItem) => void
  onBack: () => void
  onTapSet: (item: TrainItem, i: number) => void
  onEditSet: (item: TrainItem, i: number, patch: Partial<PlannedValues>) => void
  onRemoveSet: (item: TrainItem, i: number) => void
  finale: ReactNode
}) {
  const cardRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x0: number; y0: number; dx: number; axis: 'x' | 'y' | null; t0: number } | null>(null)
  const [dx, setDx] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [entering, setEntering] = useState(false)
  // Under bytet: inga övergångar, så att kortet bakom (som redan växt fram) blir det översta utan att något glider tillbaka
  const [snap, setSnap] = useState(false)

  const current = index < items.length ? items[index] : null
  const next = index + 1 < items.length ? items[index + 1] : null
  const remainingBehind = Math.max(0, items.length - index - 1)
  // Visa hur man sveper tills man har gjort det en gång
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem('level.swiped')
    } catch {
      return false
    }
  })
  const markSwiped = () => {
    setHint(false)
    try {
      localStorage.setItem('level.swiped', '1')
    } catch {
      /* ignoreras */
    }
  }

  const complete = () => {
    if (leaving || !current) return
    markSwiped()
    if (reducedMotion()) {
      setDx(0)
      onDone(current)
      return
    }
    setLeaving(true)
    setDx(-window.innerWidth * 1.2)
    window.setTimeout(() => {
      setSnap(true)
      setLeaving(false)
      setDx(0)
      onDone(current)
      requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)))
    }, 260)
  }

  const back = () => {
    if (index === 0) return
    setDx(0)
    onBack()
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
    d.dx = mx < 0 ? mx : index > 0 ? mx * 0.6 : mx * 0.2
    setDx(d.dx)
  }

  const onPointerUp = (e: RPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.id !== e.pointerId || d.axis !== 'x') return
    const w = cardRef.current?.offsetWidth ?? 320
    const velocity = d.dx / Math.max(1, performance.now() - d.t0)
    if (d.dx < -w * 0.33 || (d.dx < -40 && velocity < -0.6)) complete()
    else if (index > 0 && (d.dx > w * 0.25 || (d.dx > 30 && velocity > 0.6))) back()
    else setDx(0)
  }

  if (!current) {
    return (
      <div className="deck">
        {finale}
        {items.length > 0 && (
          <button type="button" className="link-btn" onClick={onBack}>
            Tillbaka till sista övningen
          </button>
        )}
      </div>
    )
  }

  const progress = Math.min(1, Math.max(0, -dx / 140))
  const dragging = drag.current?.axis === 'x'

  return (
    <div className="deck">
      {/* Nästa övning hänger över kortet, så du vet vart du ska innan du sveper */}
      {showNext && (
      <div className="deck-next" aria-live="polite" key={next?.exercise.id ?? 'finale'}>
        <span className="label">Nästa</span>
        <span className="deck-next-name">{next ? next.exercise.name : 'Finisher och avslut'}</span>
        {next && (
          <span className="deck-next-meta num">
            {repLabel(next.slot)}
            {!next.bodyweight && next.planned[0]?.kg ? ` · ${kg(next.planned[0].kg)} kg` : ''}
          </span>
        )}
      </div>
      )}
      <div className={remainingBehind > 0 ? 'deck-stack deck-stack--pile' : 'deck-stack'}>
        {/* Korthög: kanter från kommande kort syns under det översta */}
        {remainingBehind > 1 && <div className="deck-ghost" aria-hidden style={{ transform: `translateY(${34 - progress * 17}px) scale(${0.88 + progress * 0.05})` }} />}
        {next && (
          <div className="deck-card deck-card--next" aria-hidden style={{ transform: `translateY(${17 - progress * 17}px) scale(${0.94 + progress * 0.06})`, ['--p' as string]: progress }}>
            <ExerciseCard item={next} total={items.length} logged={loggedFor(next)} pb={null} interactive={false} onTapSet={() => {}} onEditSet={() => {}} onRemoveSet={() => {}} />
          </div>
        )}
        <div
          ref={cardRef}
          className={['deck-card', (dragging || snap) && 'deck-card--drag', entering && 'deck-card--enter', hint && !dragging && dx === 0 && !reducedMotion() && 'deck-card--hint'].filter(Boolean).join(' ')}
          style={{ transform: `translateX(${dx}px) rotate(${dx / 28}deg)` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-label={`Övning ${index + 1} av ${items.length}: ${current.exercise.name}`}
        >
          <span className="deck-stamp" style={{ opacity: progress }} aria-hidden>
            Klar
          </span>
          <span className="deck-grip" style={{ opacity: 1 - progress }} aria-hidden>
            <CaretLeft size={18} weight="bold" />
          </span>
          <ExerciseCard
            key={`${current.index}-${current.exercise.id}`}
            item={current}
            total={items.length}
            logged={loggedFor(current)}
            pb={pbFor(current)}
            interactive
            onTapSet={(i) => onTapSet(current, i)}
            onEditSet={(i, p) => onEditSet(current, i, p)}
            onRemoveSet={(i) => onRemoveSet(current, i)}
          />
        </div>
      </div>
      <div className="deck-actions">
        <span className="small muted">{index === 0 ? 'Svep åt vänster när övningen är klar' : 'Svep vänster när du är klar · höger för att gå tillbaka'}</span>
        {/* Ingen synlig knapp – man sveper. Dold knapp för skärmläsare och tangentbord. */}
        <button type="button" className="sr-only" onClick={complete}>
          Övningen klar, nästa
        </button>
      </div>
      {hint && <SwipeTutorial onDone={markSwiped} />}
    </div>
  )
}

/* ---------- Vägning ---------- */

/** Väg in dig direkt på startsidan: förifyllt med senaste vikten, steg om 0,1 kg */
export function WeighIn({ date, todayKg, lastKg }: { date: string; todayKg: number | null; lastKg: number | null }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState(todayKg ?? lastKg ?? 80)
  const [text, setText] = useState(kg1(v))
  const set = (n: number) => {
    const r = Math.max(30, Math.round(n * 10) / 10)
    setV(r)
    setText(kg1(r))
  }
  if (!open) {
    return (
      <div className="weighin">
        <span className="small muted">
          {todayKg != null ? (
            <>
              Vägd idag <strong className="num">{kg1(todayKg)} kg</strong>
            </>
          ) : (
            'Ingen vägning idag – helt okej, snittet klarar sig.'
          )}
        </span>
        <button
          type="button"
          className="btn btn--secondary deck-done-btn"
          onClick={() => {
            set(todayKg ?? lastKg ?? 80)
            setOpen(true)
          }}
        >
          {todayKg != null ? 'Ändra' : 'Väg dig'}
        </button>
      </div>
    )
  }
  return (
    <div className="wedit">
      <div className="wedit-row">
        <button type="button" className="wedit-step" aria-label="Minska 0,1 kg" onClick={() => set(v - 0.1)}>
          −
        </button>
        <label className="wedit-field">
          <span className="sr-only">Vikt idag</span>
          <input
            className="input input--num num"
            inputMode="decimal"
            value={text}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setText(e.target.value)
              const n = parseNum(e.target.value)
              if (n != null) setV(n)
            }}
          />
          <span className="num-input-unit">kg</span>
        </label>
        <button type="button" className="wedit-step" aria-label="Öka 0,1 kg" onClick={() => set(v + 0.1)}>
          +
        </button>
      </div>
      <div className="wedit-actions">
        <button type="button" className="link-btn" onClick={() => setOpen(false)}>
          Avbryt
        </button>
        <button
          type="button"
          className="btn btn--primary deck-done-btn"
          onClick={async () => {
            if (v >= 30 && v <= 300) await db.weighins.put({ date, kg: Math.round(v * 10) / 10 })
            setOpen(false)
          }}
        >
          Spara
        </button>
      </div>
    </div>
  )
}

const kg1 = (n: number) => formatNumber(n, 1)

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
