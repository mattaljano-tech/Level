import { useState } from 'react'
import { ArrowsLeftRight, Check, Play } from '@phosphor-icons/react'
import { EXERCISES } from '../data/exercises'
import { exerciseMedia } from '../data/media'
import { PROGRAM, SESSION_BY_ID } from '../data/program'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { ACTIVE_KEY, patchActive, type ActiveState } from '../logic/active'
import { resolveSlot } from '../logic/program'
import { ExerciseVideo } from '../components/media'
import { useProfile } from '../profile'
import { patchPlan, slotFor, usePlan } from './plan'

/*
 * Coachens svar kan peka på appens egna övningar med koden [[id]].
 * Koden visas som övningens namn, och under svaret kommer ett kort per övning
 * med video och – under ett pass – en knapp som byter övningen. Inget byts utan tryck.
 */

const TOKEN = /\[\[([a-z0-9-]+)\]\]/g
const REPLIES = /\[\[svar:([^\]]*)\]\]/i

/** Döljer en kod som håller på att strömmas in, t.ex. "[[benp" */
function trimPartial(text: string) {
  return text.replace(/\[\[[^\]]*\]?$/, '')
}

/** Coachens svarsförslag: [[svar: Ja | Nej | Visa alternativ]] i slutet av svaret */
export function parseReplies(text: string): string[] {
  const m = text.match(REPLIES)
  if (!m) return []
  return m[1]
    .split('|')
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 60)
    .slice(0, 4)
}

export function CoachText({ text, streaming }: { text: string; streaming: boolean }) {
  const raw = (streaming ? trimPartial(text) : text).replace(REPLIES, '').trimEnd()
  // En rad med bara koder visas som kort, inte som namn i texten
  const onlyCodes = /^(\s*\[\[[a-z0-9-]+\]\]\s*)+$/
  const cardOnly = raw.split('\n').filter((l) => onlyCodes.test(l)).join(' ')
  const shown = raw
    .split('\n')
    .filter((l) => !onlyCodes.test(l))
    .join('\n')
    .trimEnd()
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
  for (const m of cardOnly.matchAll(TOKEN)) if (EXERCISES[m[1]] && !ids.includes(m[1])) ids.push(m[1])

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

export function Suggestion({ id }: { id: string }) {
  const profile = useProfile()
  const ex = EXERCISES[id]
  const media = exerciseMedia(id, profile.sex)
  const [show, setShow] = useState(false)
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const workout = useLive(() => (active ? db.workouts.get(active.workoutId) : undefined), [active?.workoutId])
  const done = useLive(() => db.workouts.filter((w) => !!w.endedAt).count(), []) ?? 0
  const plan = usePlan()

  // Under passet byts övningen i passet, före passet i dagens plan. Bara till en övning som passar platsen.
  const live = !!active && !!workout && !workout.endedAt
  const session = live ? SESSION_BY_ID[workout!.sessionId] : PROGRAM[done % PROGRAM.length]
  const place = live ? workout!.place : (plan?.place ?? 'gym')
  const swaps = live ? active!.swaps : (plan?.swaps ?? {})
  const chosen = Object.values(swaps).includes(id)
  const slot = chosen ? null : slotFor(id, session, place, profile.equipment, swaps, live ? active!.current : 0)

  const swap = async () => {
    if (slot == null) return
    const def = resolveSlot(session.slots[slot], place, profile.equipment)
    const next = { ...swaps }
    if (id === def.id) delete next[slot]
    else next[slot] = id
    if (live) await patchActive({ swaps: next })
    else patchPlan({ swaps: next })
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
          <span className="coach-ex-sub">{slot != null ? `I stället för ${(swaps[slot] ? EXERCISES[swaps[slot]] : resolveSlot(session.slots[slot], place, profile.equipment)).name}` : ex.primary.join(', ')}</span>
        </div>
        {chosen ? (
          <span className="coach-ex-done">
            <Check size={16} aria-hidden /> Vald
          </span>
        ) : (
          slot != null && (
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
