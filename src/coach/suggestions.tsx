import { useState } from 'react'
import { ArrowsLeftRight, Check, Play } from '@phosphor-icons/react'
import { EXERCISES } from '../data/exercises'
import { exerciseMedia } from '../data/media'
import { SESSION_BY_ID } from '../data/program'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { ACTIVE_KEY, patchActive, type ActiveState } from '../logic/active'
import { resolveSlot } from '../logic/program'
import { ExerciseVideo } from '../components/media'
import { useProfile } from '../profile'
import { alternativesFor } from './context'

/*
 * Coachens svar kan peka på appens egna övningar med koden [[id]].
 * Koden visas som övningens namn, och under svaret kommer ett kort per övning
 * med video och – under ett pass – en knapp som byter övningen. Inget byts utan tryck.
 */

const TOKEN = /\[\[([a-z0-9-]+)\]\]/g

/** Döljer en kod som håller på att strömmas in, t.ex. "[[benp" */
function trimPartial(text: string) {
  return text.replace(/\[\[[a-z0-9-]*\]?$/, '')
}

export function CoachText({ text, streaming }: { text: string; streaming: boolean }) {
  const shown = streaming ? trimPartial(text) : text
  const parts: (string | { id: string })[] = []
  const ids: string[] = []
  let last = 0
  for (const m of shown.matchAll(TOKEN)) {
    const id = m[1]
    if (!EXERCISES[id]) continue
    parts.push(shown.slice(last, m.index), { id })
    if (!ids.includes(id)) ids.push(id)
    last = m.index! + m[0].length
  }
  parts.push(shown.slice(last))

  return (
    <>
      <p className="coach-msg">
        {parts.map((p, i) => (typeof p === 'string' ? p.replace(TOKEN, '') : <strong key={i} className="coach-ex-name">{EXERCISES[p.id].name}</strong>))}
        {streaming && <span className="coach-caret" aria-hidden />}
      </p>
      {!streaming && ids.length > 0 && (
        <div className="coach-exs">
          {ids.slice(0, 4).map((id) => (
            <Suggestion key={id} id={id} />
          ))}
        </div>
      )}
    </>
  )
}

function Suggestion({ id }: { id: string }) {
  const profile = useProfile()
  const ex = EXERCISES[id]
  const media = exerciseMedia(id, profile.sex)
  const [show, setShow] = useState(false)
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const workout = useLive(() => (active ? db.workouts.get(active.workoutId) : undefined), [active?.workoutId])

  // Byte går bara under ett pass, och bara till en övning som passar platsen just nu
  const alt = active && workout && !workout.endedAt ? alternativesFor(active, workout.place, profile.equipment, workout.sessionId) : null
  const isCurrent = alt?.current.id === id
  const canSwap = !!alt && alt.list.some((e) => e.id === id)

  const swap = async () => {
    if (!alt || !active || !workout) return
    const def = resolveSlot(SESSION_BY_ID[workout.sessionId].slots[alt.slotIndex], workout.place, profile.equipment)
    const next = { ...active.swaps }
    if (id === def.id) delete next[alt.slotIndex]
    else next[alt.slotIndex] = id
    await patchActive({ swaps: next })
  }

  return (
    <div className="coach-ex">
      <div className="coach-ex-row">
        <button type="button" className="coach-ex-thumb" onClick={() => media && setShow((s) => !s)} disabled={!media} aria-label={media ? `Visa video: ${ex.name}` : ex.name}>
          {media ? (
            <>
              <img src={media.thumb} alt="" loading="lazy" />
              <Play weight="fill" size={14} className="coach-ex-play" aria-hidden />
            </>
          ) : (
            <span aria-hidden>{ex.name.slice(0, 1)}</span>
          )}
        </button>
        <div className="coach-ex-text">
          <span className="coach-ex-title">{ex.name}</span>
          <span className="coach-ex-sub">{ex.primary.join(', ')}</span>
        </div>
        {isCurrent ? (
          <span className="coach-ex-done">
            <Check size={16} aria-hidden /> Vald
          </span>
        ) : (
          canSwap && (
            <button type="button" className="coach-ex-swap" onClick={swap}>
              <ArrowsLeftRight size={16} aria-hidden /> Byt
            </button>
          )
        )}
      </div>
      {show && media && <ExerciseVideo media={media} name={ex.name} />}
    </div>
  )
}
