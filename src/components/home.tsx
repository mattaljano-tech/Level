import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CaretLeft, PencilSimple } from '@phosphor-icons/react'
import { db, type Daily, type SetLog } from '../db/db'
import type { Overrides } from '../logic/progression'
import { repLabel } from '../logic/program'
import { plainOf } from '../data/plain'
import type { PbResult, PlannedValues, TrainItem } from '../logic/training'
import { href } from '../router'
import { CheckRow, parseNum } from './form'
import { formatNumber } from './ui'
import { exerciseMedia } from '../data/media'
import { useProfile } from '../profile'
import { effortText } from '../data/effort'
import { LadderButton } from './ladder'
import { DigitWheel } from './DigitWheel'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)

/** "8" om alla set har samma mål, annars "8 · 8 · 7" */
function goalText(reps: number[]) {
  return reps.every((r) => r === reps[0]) ? String(reps[0] ?? '') : reps.join(' · ')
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
  const { sex } = useProfile()
  const thumb = exerciseMedia(exercise.id, sex)?.thumb
  const canEditWeight = interactive && !bodyweight && target.kg != null
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

  const range = slot.repMin === slot.repMax ? `${slot.repMin}` : `${slot.repMin}–${slot.repMax}`
  const per = slot.unit === 'reps/ben' ? ' per ben' : slot.unit === 'reps/sida' ? ' per sida' : ' per set'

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
          {plainOf(exercise.id) && <span className="card-plain">{plainOf(exercise.id)}</span>}
        </div>
        {/* Liten bild i hörnet – byts mot riktig bild/animation när den finns */}
        <a className="card-thumb" href={href('ovningar', exercise.id)} draggable={false} aria-label={`${exercise.name}, visa övningen`}>
          {thumb ? (
            <img className="card-thumb-img" src={thumb} alt="" draggable={false} />
          ) : (
            <span className="card-thumb-ph" aria-hidden>
              {exercise.name.slice(0, 1)}
            </span>
          )}
        </a>
      </div>

      <div className="carousel-body">
        {/* Bara det som behövs: vikt och hur många set */}
        <div className={target.kind === 'increase' ? 'card-hero card-hero--up' : 'card-hero'}>
          <div className="card-hero-kg">
            <span className="label">Vikt</span>
            {canEditWeight ? (
              <button type="button" className="hero-kg hero-kg--edit num" onPointerDown={stop} onClick={() => setEditingWeight(true)} aria-label={`Ändra vikt, nu ${kg(target.kg!)} kg`}>
                {kg(target.kg!)}
                <span className="hero-unit">kg</span>
                <PencilSimple className="hero-pencil" size={18} aria-hidden />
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
              Sikta på {goalText(planned.map((p) => p.reps))} lyft{per}
            </span>
          </div>
        </div>

        {effortText(exercise, item.intro) && <p className="card-effort">{effortText(exercise, item.intro)}</p>}
        {(target.kind === 'restart' || target.kind === 'levelup') && (
          <p className="card-note" onPointerDown={stop}>
            {target.message}{' '}
            {target.kind === 'levelup' && target.harder && interactive && (
              <LadderButton from={exercise} to={target.harder} label={(n) => `Byt till ${n.toLowerCase()}`} />
            )}
          </p>
        )}

        {editingWeight && target.kg != null && (
          <WeightEditor exerciseId={exercise.id} value={target.kg} step={step} manual={target.kind === 'manual'} onClose={() => setEditingWeight(false)} />
        )}

        {interactive && <p className="set-help">Tryck på setet när du har gjort det. Blev det färre lyft – tryck igen och ändra.</p>}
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
                aria-label={l ? `Set ${i + 1}: ${r} lyft gjort, tryck för att ändra` : `Set ${i + 1}, mål ${r} lyft. Tryck när det är gjort`}
              >
                <span className="setdot-reps num">{l ? '✓' : i + 1}</span>
                <span className="setdot-sub">{l ? `${r} lyft` : `mål ${r}`}</span>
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
              <strong>Så blir det tyngre:</strong> klarar du {slot.repMax} lyft i alla set ({range} är spannet) {bodyweight ? 'gör du övningen svårare nästa gång' : 'ökar vikten nästa gång'}.
            </p>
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
            {exercise.easier && <LadderButton from={exercise} to={exercise.easier} label={(n) => `För tungt? Byt till ${n.toLowerCase()}`} />}
            {exercise.harder && target.kind !== 'levelup' && <LadderButton from={exercise} to={exercise.harder} label={(n) => `För lätt? Byt till ${n.toLowerCase()}`} />}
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

/** Visas en gång, efter att första övningens alla set är gjorda: så går man vidare */
export function SwipeTutorial({ onDone }: { onDone: () => void }) {
  // Portal till body: inglidningsanimationer på startsidan får inte bli dess ram
  return createPortal(
    <div className="tutorial" role="dialog" aria-modal="true" aria-label="Så går du vidare">
      <svg className="tutorial-hand" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M26 34V14a5 5 0 0 1 10 0v16l12 3a6 6 0 0 1 4.5 7l-2.5 12a8 8 0 0 1-8 6H31a8 8 0 0 1-6.4-3.2L14 40a4.5 4.5 0 0 1 7-5.6z" fill="#EDEBE7" stroke="#111214" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <p className="tutorial-title">
        Snyggt – första övningen
        <br />
        är klar
      </p>
      <p className="tutorial-text">
        Tryck på knappen under kortet – eller svep kortet åt vänster – för att gå till nästa övning.
      </p>
      <button type="button" className="btn btn--primary" onClick={onDone}>
        Uppfattat
      </button>
    </div>,
    document.body,
  )
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Ask = 'unmarked' | 'edit'

/**
 * Frågan när en övning lämnas med set som inte är markerade: gjorde du dem eller hoppade du över dem?
 * Svaret avgör vad som loggas, så att statistik och personbästa stämmer.
 * Är alla set markerade går man vidare direkt – svepet ska kännas som ett svep.
 */
function DoneSheet({
  ask,
  item,
  logged,
  nextName,
  onFillAndNext,
  onFillAndEdit,
  onSkip,
  onNext,
  onEditSet,
  onClose,
}: {
  ask: Ask
  item: TrainItem
  logged: (SetLog | undefined)[]
  nextName: string
  onFillAndNext: () => void
  onFillAndEdit: () => void
  onSkip: () => void
  onNext: () => void
  onEditSet: (i: number, reps: number) => void
  onClose: () => void
}) {
  const missing = logged.filter((l) => !l).length
  const goals = item.planned.map((p) => p.reps)
  const goal = goalText(goals)
  const unit = item.slot.unit === 'reps/ben' ? ' per ben' : item.slot.unit === 'reps/sida' ? ' per sida' : ''

  return createPortal(
    <div className="sheet-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <p className="sheet-kicker">{item.exercise.name}</p>
        {ask === 'unmarked' && (
          <>
            <h2 className="sheet-title" id="sheet-title">
              {missing === 1 ? '1 set är inte markerat' : `${missing} set är inte markerade`}
            </h2>
            <div className="sheet-actions">
              <button type="button" className="btn btn--primary btn--block" onClick={onFillAndNext}>
                Jag gjorde dem – {goal} lyft{unit}
              </button>
              <button type="button" className="btn btn--secondary btn--block" onClick={onFillAndEdit}>
                Jag gjorde dem, men färre lyft
              </button>
              <button type="button" className="btn btn--secondary btn--block" onClick={onSkip}>
                Jag hoppade över dem
              </button>
            </div>
          </>
        )}
        {ask === 'edit' && (
          <>
            <h2 className="sheet-title" id="sheet-title">
              Hur många lyft blev det?
            </h2>
            <div className="sheet-sets">
              {logged.map((l, i) =>
                l ? (
                  <div className="sheet-set" key={i}>
                    <span className="sheet-set-name">Set {i + 1}</span>
                    <button type="button" className="wedit-step" aria-label={`Set ${i + 1}, ett lyft färre`} onClick={() => onEditSet(i, Math.max(0, l.reps - 1))}>
                      −
                    </button>
                    <span className="sheet-set-val num">
                      {l.reps} <span className="kpi-unit">lyft</span>
                    </span>
                    <button type="button" className="wedit-step" aria-label={`Set ${i + 1}, ett lyft till`} onClick={() => onEditSet(i, l.reps + 1)}>
                      +
                    </button>
                  </div>
                ) : null,
              )}
            </div>
            <div className="sheet-actions">
              <button type="button" className="btn btn--primary btn--block" onClick={onNext}>
                Spara – vidare till {nextName}
              </button>
            </div>
          </>
        )}
        <button type="button" className="link-btn sheet-close" onClick={onClose}>
          Tillbaka till övningen
        </button>
      </div>
    </div>,
    document.body,
  )
}

/**
 * Kortlek med dagens övningar. Knappen under kortet eller svep vänster går vidare, svep höger backar.
 * Vertikal scroll fungerar som vanligt på kortet.
 * preview = passet har inte startat: bara en nedtonad förhandsvisning av första övningen.
 */
/** Hela dagens pass i en rad per övning – syns före start */
function PassLineup({ items }: { items: TrainItem[] }) {
  const { sex } = useProfile()
  return (
    <ol className="lineup" aria-label="Dagens pass">
      {items.map((it, i) => {
        const thumb = exerciseMedia(it.exercise.id, sex)?.thumb
        const w = it.bodyweight ? 'kroppsvikt' : it.planned[0]?.kg ? `${kg(it.planned[0].kg)} kg` : 'testa vikt'
        return (
          <li key={it.index}>
            <a className="lineup-row" href={href('ovningar', it.exercise.id)} aria-label={`${it.exercise.name}, visa övningen`}>
              <span className="lineup-num num">{i + 1}</span>
              {thumb ? <img className="lineup-thumb" src={thumb} alt="" loading="lazy" /> : <span className="lineup-thumb" aria-hidden />}
              <span className="lineup-name">{it.exercise.name}</span>
              <span className="lineup-meta num">
                {it.planned.length}×{repLabel(it.slot).replace(/^\d+×/, '')} · {w}
              </span>
            </a>
          </li>
        )
      })}
    </ol>
  )
}

export function SwipeDeck({
  items,
  index,
  loggedFor,
  pbFor,
  onDone,
  onFill,
  onBack,
  onTapSet,
  onEditSet,
  onRemoveSet,
  finale,
  preview = false,
}: {
  preview?: boolean
  items: TrainItem[]
  index: number
  loggedFor: (item: TrainItem) => (SetLog | undefined)[]
  pbFor: (item: TrainItem) => PbResult | null
  /** fill = logga set som inte bockats av */
  onDone: (item: TrainItem, fill: boolean) => void
  /** Logga omarkerade set utan att gå vidare */
  onFill: (item: TrainItem) => Promise<void>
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
  const [ask, setAsk] = useState<Ask | null>(null)
  // Under bytet: inga övergångar, så att kortet bakom (som redan växt fram) blir det översta utan att något glider tillbaka
  const [snap, setSnap] = useState(false)

  const current = index < items.length ? items[index] : null
  const next = index + 1 < items.length ? items[index + 1] : null
  const remainingBehind = Math.max(0, items.length - index - 1)
  const logged = current ? loggedFor(current) : []
  const allDone = logged.length > 0 && logged.every(Boolean)
  // Visa hur man går vidare en gång – när första övningens set är gjorda, inte innan passet ens börjat
  const [swiped, setSwiped] = useState(() => {
    try {
      return !!localStorage.getItem('level.swiped')
    } catch {
      return true
    }
  })
  const hint = !preview && !swiped && allDone && !ask
  const markSwiped = () => {
    setSwiped(true)
    try {
      localStorage.setItem('level.swiped', '1')
    } catch {
      /* ignoreras */
    }
  }

  const leave = (item: TrainItem, fill: boolean) => {
    setAsk(null)
    markSwiped()
    if (reducedMotion()) {
      setDx(0)
      onDone(item, fill)
      return
    }
    setLeaving(true)
    setDx(-window.innerWidth * 1.2)
    window.setTimeout(() => {
      setSnap(true)
      setLeaving(false)
      setDx(0)
      onDone(item, fill)
      requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)))
    }, 260)
  }

  /** Knappen, fliken eller svepet: vidare direkt, fråga bara om något set inte är markerat */
  const complete = () => {
    if (leaving || !current) return
    if (logged.some((l) => !l)) {
      setDx(0)
      setAsk('unmarked')
    } else {
      leave(current, true)
    }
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
    if (preview || leaving || e.button !== 0) return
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

  /* Före start: första övningen i full färg och hela passet under – så man får lust att köra */
  if (preview) {
    return (
      <div className="deck deck--preview" aria-label={`Första övningen: ${current.exercise.name}`}>
        <p className="deck-preview-label">
          <span className="deck-preview-kicker">Först ut</span> · {items.length} övningar idag
        </p>
        <div className="deck-card deck-card--preview" aria-hidden>
          <ExerciseCard item={current} total={items.length} logged={[]} pb={null} interactive={false} onTapSet={() => {}} onEditSet={() => {}} onRemoveSet={() => {}} />
        </div>
        <PassLineup items={items} />
      </div>
    )
  }

  const progress = Math.min(1, Math.max(0, -dx / 140))
  const dragging = drag.current?.axis === 'x'
  const nextName = next ? next.exercise.name : 'avslutningen'

  return (
    <div className="deck">
      {/* Nästa övning hänger över kortet, så du vet vart du ska innan du går vidare */}
      <div className="deck-next" aria-live="polite" key={next?.exercise.id ?? 'finale'}>
        <span className="label">Nästa</span>
        <span className="deck-next-name">{next ? next.exercise.name : 'Valfri avslutning'}</span>
        {next && (
          <span className="deck-next-meta num">
            {repLabel(next.slot)}
            {!next.bodyweight && next.planned[0]?.kg ? ` · ${kg(next.planned[0].kg)} kg` : ''}
          </span>
        )}
      </div>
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
          {/* Fliken i kanten går också att trycka på – samma som knappen under kortet */}
          <button
            type="button"
            className="deck-grip"
            style={{ opacity: 1 - progress }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={complete}
            aria-label={`Klar med ${current.exercise.name}, gå vidare`}
            tabIndex={-1}
          >
            <CaretLeft size={18} weight="bold" aria-hidden />
          </button>
          <ExerciseCard
            key={`${current.index}-${current.exercise.id}`}
            item={current}
            total={items.length}
            logged={logged}
            pb={pbFor(current)}
            interactive
            onTapSet={(i) => onTapSet(current, i)}
            onEditSet={(i, p) => onEditSet(current, i, p)}
            onRemoveSet={(i) => onRemoveSet(current, i)}
          />
        </div>
      </div>
      <div className="deck-actions">
        {/* Synlig knapp – svep är en genväg, inte enda vägen. Svettiga fingrar sveper dåligt. */}
        <button type="button" className={allDone ? 'btn btn--primary btn--block deck-next-btn' : 'btn btn--secondary btn--block deck-next-btn'} onClick={complete}>
          <span className="deck-next-btn-text">{allDone ? `Nästa: ${nextName}` : 'Klar med övningen'}</span>
          <ArrowRight size={20} weight="bold" aria-hidden />
        </button>
        <span className="small muted deck-swipe-hint">{index === 0 ? 'eller svep kortet åt vänster' : 'eller svep vänster · svep höger för att backa'}</span>
      </div>
      {hint && <SwipeTutorial onDone={markSwiped} />}
      {ask && (
        <DoneSheet
          ask={ask}
          item={current}
          logged={logged}
          nextName={nextName}
          onFillAndNext={async () => {
            await onFill(current)
            leave(current, true)
          }}
          onFillAndEdit={async () => {
            await onFill(current)
            setAsk('edit')
          }}
          onSkip={() => leave(current, false)}
          onNext={() => leave(current, true)}
          onEditSet={(i, reps) => onEditSet(current, i, { reps })}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  )
}

/* ---------- Vägning ---------- */

/** Väg in dig direkt på startsidan: förifyllt med senaste vikten, steg om 0,1 kg */
export function WeighIn({ date, todayKg, lastKg, openSignal = 0 }: { date: string; todayKg: number | null; lastKg: number | null; openSignal?: number }) {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState(todayKg ?? lastKg ?? 80)
  const set = (n: number) => setV(Math.max(30, Math.round(n * 10) / 10))
  // Tryck på "Din vikt" överst på startsidan öppnar vägningen direkt
  useEffect(() => {
    if (openSignal > 0) {
      set(todayKg ?? lastKg ?? 80)
      setOpen(true)
    }
  }, [openSignal])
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
    <div className="wedit wedit--wheel">
      {/* Sifferhjul som i onboardingen – rulla i stället för att skriva */}
      <DigitWheel label="Vikt idag" unit="kg" decimals={1} min={30} max={300} value={v} onChange={(n) => setV(Math.round(n * 10) / 10)} />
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


/* ---------- Dagsform: en fråga, tre svar ---------- */

export type Mood = 'pigg' | 'vanligt' | 'trott'

/** Sparas som sömn/energi så att befintlig logik (låg dagsform = håll vikterna) fungerar som förut */
export const MOODS: { id: Mood; label: string; sub: string; sleep: number; energy: number }[] = [
  { id: 'pigg', label: 'Pigg', sub: 'Kör på', sleep: 4, energy: 4 },
  { id: 'vanligt', label: 'Som vanligt', sub: 'Kör på', sleep: 3, energy: 3 },
  { id: 'trott', label: 'Trött', sub: 'Samma vikter som sist', sleep: 2, energy: 2 },
]

export function moodOf(d: Daily | undefined): Mood | null {
  if (!d || d.sleep == null || d.energy == null) return null
  if (d.sleep <= 2 || d.energy <= 2 || d.sleep + d.energy <= 5) return 'trott'
  return d.sleep + d.energy >= 8 ? 'pigg' : 'vanligt'
}

export async function saveMood(date: string, mood: Mood): Promise<Daily> {
  const m = MOODS.find((x) => x.id === mood)!
  const cur = (await db.daily.get(date)) ?? { date }
  const next = { ...cur, sleep: m.sleep, energy: m.energy }
  await db.daily.put(next)
  return next
}

export function MoodButtons({ value, onPick }: { value: Mood | null; onPick: (m: Mood) => void }) {
  return (
    <div className="moods" role="radiogroup" aria-label="Hur känns det idag?">
      {MOODS.map((m) => (
        <button key={m.id} type="button" role="radio" aria-checked={value === m.id} className="mood" onClick={() => onPick(m.id)}>
          <span className="mood-label">{m.label}</span>
          <span className="mood-sub">{m.sub}</span>
        </button>
      ))}
    </div>
  )
}

/** Dagsform i Pass-fliken – samma tre svar som när man startar passet på startsidan */
export function FormCheck({ date, daily }: { date: string; daily: Daily | undefined }) {
  return <MoodButtons value={moodOf(daily)} onPick={(m) => void saveMood(date, m)} />
}

/** Frågan när man trycker Starta passet – ett tryck, eller hoppa över */
export function MoodSheet({ onPick, onSkip, onClose }: { onPick: (m: Mood) => void; onSkip: () => void; onClose: () => void }) {
  return createPortal(
    <div className="sheet-wrap" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mood-title">
        <h2 className="sheet-title" id="mood-title">
          Hur känns det idag?
        </h2>
        <p className="sheet-kicker" style={{ marginTop: 'var(--s-1)' }}>
          Är du trött håller appen vikterna i stället för att öka.
        </p>
        <div style={{ marginTop: 'var(--s-4)' }}>
          <MoodButtons value={null} onPick={onPick} />
        </div>
        <button type="button" className="link-btn sheet-close" onClick={onSkip}>
          Hoppa över och starta
        </button>
      </div>
    </div>,
    document.body,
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
