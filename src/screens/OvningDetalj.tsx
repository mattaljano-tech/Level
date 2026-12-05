import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { ArrowLeft, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { MediaPlaceholder, Row, Section, formatNumber } from '../components/ui'
import { EXERCISES } from '../data/exercises'
import { EQUIPMENT_LABEL } from '../data/types'
import { canDoAtHome, repLabel, usageOf } from '../logic/program'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import type { Overrides } from '../logic/progression'
import { useProfile } from '../profile'
import { exerciseMedia } from '../data/media'
import { ExerciseVideo } from '../components/media'
import { href } from '../router'
import { browseList, getBrowse } from '../logic/exerciseBrowse'

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Åt vilket håll nästa övning ska glida in – sätts precis innan bytet */
let enterFrom: 'left' | 'right' | null = null

/**
 * Svep åt sidan för att bläddra mellan övningarna – i samma lista och ordning som i fliken
 * (Gym/Hemma och muskelgrupp). Vertikal scroll fungerar som vanligt.
 */
function useExerciseSwipe(id: string, equipment: Parameters<typeof browseList>[2]) {
  const b = getBrowse()
  let list = browseList(b.filter, b.place, equipment)
  // Öppnad via en länk till en övning utanför filtret: bläddra bland alla i stället
  if (!list.some((e) => e.id === id)) list = browseList('Alla', b.place, equipment)
  if (!list.some((e) => e.id === id)) list = browseList('Alla', b.place === 'gym' ? 'hemma' : 'gym', equipment)
  const index = list.findIndex((e) => e.id === id)
  const prev = index > 0 ? list[index - 1] : null
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null

  const [dx, setDx] = useState(0)
  const [enter] = useState(() => {
    const e = enterFrom
    enterFrom = null
    return e
  })
  const drag = useRef<{ id: number; x0: number; y0: number; axis: 'x' | 'y' | null; t0: number } | null>(null)
  const leaving = useRef(false)

  const go = (to: 'prev' | 'next') => {
    const target = to === 'prev' ? prev : next
    if (!target || leaving.current) return
    leaving.current = true
    enterFrom = to === 'next' ? 'right' : 'left'
    const swap = () => window.location.replace(href('ovningar', target.id))
    if (reducedMotion()) return swap()
    setDx(to === 'next' ? -window.innerWidth : window.innerWidth)
    window.setTimeout(swap, 180)
  }

  // Piltangenter vänster/höger på tangentbord
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowLeft') go('prev')
      else if (e.key === 'ArrowRight') go('next')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const handlers = {
    onPointerDown: (e: RPointerEvent) => {
      if (e.button !== 0 || leaving.current) return
      drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, axis: null, t0: performance.now() }
    },
    onPointerMove: (e: RPointerEvent<HTMLDivElement>) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const mx = e.clientX - d.x0
      const my = e.clientY - d.y0
      if (!d.axis) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return
        d.axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y'
        if (d.axis === 'x') e.currentTarget.setPointerCapture(e.pointerId)
      }
      if (d.axis !== 'x') return
      // Motstånd i kanten när det inte finns fler övningar åt det hållet
      const blocked = (mx < 0 && !next) || (mx > 0 && !prev)
      setDx(blocked ? mx * 0.2 : mx)
    },
    onPointerUp: (e: RPointerEvent) => {
      const d = drag.current
      drag.current = null
      if (!d || d.id !== e.pointerId || d.axis !== 'x') return
      const v = dx / Math.max(1, performance.now() - d.t0)
      const far = Math.abs(dx) > window.innerWidth * 0.25 || Math.abs(v) > 0.5
      if (far && dx < 0 && next) go('next')
      else if (far && dx > 0 && prev) go('prev')
      else setDx(0)
    },
  }

  return { list, index, prev, next, go, dx, enter, handlers, dragging: drag.current?.axis === 'x' }
}

const ROLE_LABEL = { gym: 'Gym', byte: 'Byte', hemma: 'Hemma' }

export function OvningDetalj({ id }: { id: string }) {
  const profile = useProfile()
  const ex = EXERCISES[id]
  const overrides = (useLive(() => db.kv.get('weightOverrides'), [])?.value as Overrides | undefined) ?? {}
  const swipe = useExerciseSwipe(id, profile.equipment)

  if (!ex) {
    return (
      <>
        <BackLink />
        <p className="muted" style={{ marginTop: 'var(--s-4)' }}>
          Övningen finns inte.
        </p>
      </>
    )
  }

  const media = exerciseMedia(ex.id, profile.sex)
  const uses = usageOf(ex.id)
  const own = overrides[ex.id]?.kg
  const start = profile.startWeights?.[ex.id]
  const homeNote =
    ex.home === null
      ? 'Kräver gym'
      : ex.home.length === 0
        ? 'Går att göra hemma utan utrustning'
        : `Hemma med ${ex.home.map((e) => EQUIPMENT_LABEL[e].toLowerCase()).join(' och ')}`
  const related = [...new Set(uses.flatMap((u) => [u.slot.exercise, ...u.slot.swaps, ...u.slot.home]))].filter((x) => x !== ex.id)

  const pager = swipe.index >= 0 && swipe.list.length > 1 && (
    <nav className="ex-pager" aria-label="Bläddra mellan övningar">
      <button type="button" className="ex-pager-btn" disabled={!swipe.prev} onClick={() => swipe.go('prev')} aria-label={swipe.prev ? `Föregående: ${swipe.prev.name}` : 'Ingen föregående övning'}>
        <CaretLeft size={20} weight="bold" aria-hidden />
        <span className="ex-pager-name">{swipe.prev?.name ?? ''}</span>
      </button>
      <span className="ex-pager-count num" aria-live="polite">
        {swipe.index + 1} av {swipe.list.length}
      </span>
      <button type="button" className="ex-pager-btn ex-pager-btn--next" disabled={!swipe.next} onClick={() => swipe.go('next')} aria-label={swipe.next ? `Nästa: ${swipe.next.name}` : 'Ingen nästa övning'}>
        <span className="ex-pager-name">{swipe.next?.name ?? ''}</span>
        <CaretRight size={20} weight="bold" aria-hidden />
      </button>
    </nav>
  )

  return (
    <div
      className={['ex-swipe', swipe.enter && `ex-swipe--from-${swipe.enter}`, swipe.dragging && 'ex-swipe--drag'].filter(Boolean).join(' ')}
      style={swipe.dx ? { transform: `translateX(${swipe.dx}px)`, opacity: 1 - Math.min(0.5, Math.abs(swipe.dx) / 600) } : undefined}
      {...swipe.handlers}
      onPointerCancel={swipe.handlers.onPointerUp}
    >
      <div className="ex-top">
        <BackLink />
        {swipe.index >= 0 && swipe.list.length > 1 && (
          <span className="small muted num">
            {swipe.index + 1} av {swipe.list.length} · svep för nästa
          </span>
        )}
      </div>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        {ex.name}
      </h1>
      <div className="ex-meta">
        <span>{ex.primary.join(', ')}</span>
        <span>{homeNote}</span>
        {own != null ? (
          <span>Din vikt {formatNumber(own, own % 1 ? 1 : 0)} kg</span>
        ) : (
          start != null && <span>Startvikt {formatNumber(start, start % 1 ? 1 : 0)} kg</span>
        )}
      </div>

      <div style={{ marginTop: 'var(--s-4)' }}>
        {media ? <ExerciseVideo media={media} name={ex.name} /> : <MediaPlaceholder name={ex.name} muscles={ex.primary.join(' · ')} />}
      </div>

      <Section title="Utgångsläge">
        <p>{ex.setup}</p>
      </Section>

      <Section title="Utförande">
        <ol className="steps">
          {ex.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </Section>

      <Section title="Vanliga fel">
        <ul className="bullets">
          {ex.faults.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      </Section>

      <Section title="Andning">
        <p>{ex.breathing}</p>
      </Section>

      <Section title="Muskler">
        <p>
          <strong>Främst:</strong> {ex.primary.join(', ')}
        </p>
        {ex.secondary.length > 0 && (
          <p className="muted" style={{ marginTop: 'var(--s-1)' }}>
            Även: {ex.secondary.join(', ')}
          </p>
        )}
      </Section>

      {uses.length > 0 && (
        <Section title="I programmet">
          <div className="rows">
            {uses.map((u, i) => (
              <Row
                key={i}
                title={`Pass ${u.session.id} – ${u.session.title}`}
                sub={ROLE_LABEL[u.role]}
                end={<span className="row-num">{repLabel(u.slot)}</span>}
              />
            ))}
          </div>
        </Section>
      )}

      {related.length > 0 && (
        <Section title="Varianter och alternativ">
          <div className="rows">
            {related.map((rid) => {
              const r = EXERCISES[rid]
              if (!r) return null
              const home = r.home !== null && canDoAtHome(r, profile.equipment)
              return <Row key={rid} href={href('ovningar', rid)} title={r.name} sub={home ? 'Går att göra hemma' : r.home === null ? 'Gym' : 'Kräver utrustning du inte har'} />
            })}
          </div>
        </Section>
      )}

      {pager}
    </div>
  )
}

function BackLink() {
  return (
    <a className="btn btn--ghost" href={href('ovningar')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
      <ArrowLeft size={18} aria-hidden /> Övningar
    </a>
  )
}
