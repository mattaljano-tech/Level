import { useMemo, useState } from 'react'
import { ArrowsLeftRight, CaretRight } from '@phosphor-icons/react'
import { FormCheck } from '../components/home'
import { CountUp, Empty, Row, Section, Segmented, formatNumber } from '../components/ui'
import { IntervalTimer, PbBanner, RestBar, SetRow, type SetValues } from '../components/workout'
import { EXERCISES } from '../data/exercises'
import { SESSION_BY_ID } from '../data/program'
import type { Exercise, Place, Slot } from '../data/types'
import { db, type Profile, type SetLog, type Workout } from '../db/db'
import { useLive } from '../hooks/useLive'
import { useNow } from '../hooks/useNow'
import { useWakeLock } from '../hooks/useWakeLock'
import { ACTIVE_KEY, discardWorkout, elapsedMs, finishWorkout, patchActive, startWorkout, type ActiveState } from '../logic/active'
import { parseDate, today } from '../logic/dates'
import { activeSlots, adjustSets, isDeloadWeek, isIntroWeek, nextSession, programPosition, repLabel, resolveFinisher, resolveSlot, swapOptions } from '../logic/program'
import { computeTarget, isLowForm, sessionsFor, stepFor, type Overrides, type Target } from '../logic/progression'
import { bestBefore, e1rm, formatClock, restFor, summarize, warmupSets } from '../logic/session'
import { useProfile } from '../profile'
import { effortText } from '../data/effort'
import { LadderButton } from '../components/ladder'
import { href, useRoute } from '../router'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)
const bodyweightLoad = (ex: Exercise) => ex.load === 'kroppsvikt' || ex.load === 'band'

export function Pass() {
  const { sub } = useRoute()
  const active = useLive(() => db.kv.get(ACTIVE_KEY).then((r) => (r?.value as ActiveState | undefined) ?? null), [])
  const workouts = useLive(() => db.workouts.toArray(), [])
  const sets = useLive(() => db.sets.toArray(), [])

  if (active === undefined || !workouts || !sets) return <p className="muted small" style={{ paddingTop: 'var(--s-6)', textAlign: 'center' }}>Laddar…</p>

  if (sub?.startsWith('klar/')) {
    const w = workouts.find((x) => x.id === Number(sub.slice(5)))
    return w ? <SummaryView workout={w} sets={sets} workouts={workouts} /> : <Empty title="Passet finns inte." />
  }

  const workout = active ? workouts.find((w) => w.id === active.workoutId) : undefined
  if (active && workout) return <ActiveView state={active} workout={workout} sets={sets} />
  return <ReadyView workouts={workouts} />
}

/* ======================= Innan passet ======================= */

function ReadyView({ workouts }: { workouts: Workout[] }) {
  const profile = useProfile()
  const now = today()
  const daily = useLive(() => db.daily.get(now), [now])
  const planned = useLive(() => db.kv.get('plannedPlace'), [])?.value as Place | undefined
  const [placeOverride, setPlace] = useState<Place | null>(null)
  const place = placeOverride ?? planned ?? 'gym'
  const [starting, setStarting] = useState(false)

  const done = workouts.filter((w) => w.endedAt)
  const session = nextSession(done.length)
  const { week } = programPosition(profile.startDate, now)
  const deload = isDeloadWeek(week)
  const formDone = daily?.sleep != null && daily?.energy != null
  const recent = [...done].sort((a, b) => b.startedAt - a.startedAt).slice(0, 6)

  const start = async () => {
    setStarting(true)
    await startWorkout(session.id, place, deload, daily)
  }

  return (
    <>
      <div className="today-head">
        <div>
          <h1 className="today-title">{session.title}</h1>
          <p className="today-sub">
            Pass {session.id} · {session.focus}
            {deload && ' · återhämtningsvecka'}
          </p>
        </div>
        <Segmented<Place>
          label="Var tränar du?"
          value={place}
          onChange={setPlace}
          options={[
            { value: 'gym', label: 'Gym' },
            { value: 'hemma', label: 'Hemma' },
          ]}
        />
      </div>

      {deload && (
        <p className="notice" style={{ marginTop: 'var(--s-4)' }}>
          Vecka {week} är en återhämtningsvecka: samma vikter, halva antalet set. Det ger kroppen tid att återhämta sig så att du kan fortsätta öka sen.
        </p>
      )}

      {!formDone && (
        <Section title="Dagsform före passet">
          <FormCheck key={now} date={now} daily={daily} />
          <p className="field-hint">Vid låg dagsform föreslår appen att du håller vikterna i stället för att öka.</p>
        </Section>
      )}

      <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 'var(--s-5)' }} onClick={start} disabled={starting}>
        Starta passet
      </button>
      {!formDone && (
        <p className="small muted" style={{ marginTop: 'var(--s-2)', textAlign: 'center' }}>
          Dagsformen är valfri – du kan starta ändå.
        </p>
      )}

      <Section title="Kondition">
        <div className="rows">
          <Row title="Logga konditionspass" sub="Gång, cykel, promenad eller intervaller" href={href('pass', 'kondition')} end={<CaretRight size={18} aria-hidden />} />
        </div>
      </Section>

      <Section title="Senaste passen">
        {recent.length === 0 ? (
          <p className="small muted">Inga pass loggade än.</p>
        ) : (
          <div className="rows">
            {recent.map((w) => (
              <Row
                key={w.id}
                href={href('pass', `klar/${w.id}`)}
                title={`Pass ${w.sessionId} – ${SESSION_BY_ID[w.sessionId].title}`}
                sub={`${dateLabel(w.date)} · ${w.place === 'hemma' ? 'Hemma' : 'Gym'}${w.endedAt ? ` · ${Math.round((w.endedAt - w.startedAt) / 60000)} min` : ''}`}
                end={<CaretRight size={18} aria-hidden />}
              />
            ))}
          </div>
        )}
      </Section>
    </>
  )
}

function dateLabel(d: string) {
  return parseDate(d).toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })
}

/* ======================= Pågående pass ======================= */

interface Item {
  index: number
  slot: Slot
  exercise: Exercise
  target: Target
}

function ActiveView({ state, workout, sets }: { state: ActiveState; workout: Workout; sets: SetLog[] }) {
  const profile = useProfile()
  const now = useNow(1000)
  useWakeLock(true)
  const overrides = (useLive(() => db.kv.get('weightOverrides'), [])?.value as Overrides | undefined) ?? {}
  const [confirmEnd, setConfirmEnd] = useState(false)

  const session = SESSION_BY_ID[workout.sessionId]
  const mine = sets.filter((s) => s.workoutId === workout.id)
  const history = sets.filter((s) => s.workoutId !== workout.id)
  const lowForm = isLowForm({ date: workout.date, sleep: workout.sleep ?? undefined, energy: workout.energy ?? undefined })

  const intro = isIntroWeek(programPosition(profile.startDate, workout.date).week)
  const items: Item[] = activeSlots(session, workout.place, profile.equipment, !!workout.short).map((raw, index) => {
    const swapId = state.swaps[index]
    const exercise = swapId ? EXERCISES[swapId] : resolveSlot(raw, workout.place, profile.equipment)
    const target = computeTarget(exercise, raw, profile, sessionsFor(exercise.id, history), {
      lowForm,
      deload: workout.deload,
      override: overrides[exercise.id],
    })
    // Samma regler som på startsidan: återhämtningsvecka, inkörning, återstart och kortpass
    const slot = adjustSets(raw, { deload: workout.deload, intro, restart: target.kind === 'restart', short: !!workout.short })
    return { index, slot, exercise, target }
  })
  const finisherIndex = items.length
  const current = Math.min(state.current, finisherIndex)
  const go = (i: number) => {
    patchActive({ current: i })
    window.scrollTo(0, 0)
  }

  const plannedWork = items.reduce((n, it) => n + it.slot.sets, 0)
  const loggedWork = mine.filter((s) => !s.warmup).length

  const end = async () => {
    const res = await finishWorkout(workout.id!)
    window.location.hash = res === 'saved' ? href('pass', `klar/${workout.id}`) : href('hem')
  }

  return (
    <div className="active">
      <div className="today-head">
        <div>
          <h1 className="today-title">{session.title}</h1>
          <p className="today-sub">
            Pass {session.id} · {workout.place === 'hemma' ? 'Hemma' : 'Gym'}
            {workout.deload && ' · återhämtningsvecka'}
            {lowForm && ' · håll vikterna idag'}
          </p>
        </div>
        <div className="active-clock">
          <span className="label">Tid</span>
          <span className="num">{formatClock(elapsedMs(workout.startedAt, state, now))}</span>
        </div>
      </div>

      <div className="steps-bar" role="tablist" aria-label="Övningar i passet">
        {items.map((it) => {
          const doneCount = mine.filter((s) => s.slotIndex === it.index && !s.warmup).length
          const complete = doneCount >= it.slot.sets
          return (
            <button
              key={it.index}
              type="button"
              role="tab"
              aria-selected={current === it.index}
              className={complete ? 'step-chip step-chip--done' : 'step-chip'}
              onClick={() => go(it.index)}
            >
              <span className="num">{it.index + 1}</span>
              <span className="step-chip-bar" style={{ transform: `scaleX(${Math.min(1, doneCount / it.slot.sets)})` }} />
            </button>
          )
        })}
        <button
          type="button"
          role="tab"
          aria-selected={current === finisherIndex}
          className={state.finisherDone ? 'step-chip step-chip--done' : 'step-chip'}
          onClick={() => go(finisherIndex)}
        >
          <span>Slut</span>
          <span className="step-chip-bar" style={{ transform: `scaleX(${state.finisherDone ? 1 : 0})` }} />
        </button>
      </div>

      {current < finisherIndex ? (
        <ExerciseLogger
          key={`${current}-${items[current].exercise.id}`}
          item={items[current]}
          workout={workout}
          state={state}
          mine={mine.filter((s) => s.slotIndex === current)}
          allSets={sets}
          profile={profile}
        />
      ) : (
        <FinisherView place={workout.place} profile={profile} done={state.finisherDone} />
      )}

      <div className="active-nav">
        {current > 0 && (
          <button type="button" className="btn btn--secondary" onClick={() => go(current - 1)}>
            Föregående
          </button>
        )}
        {current < finisherIndex ? (
          <button
            type="button"
            className={mine.filter((s) => s.slotIndex === current && !s.warmup).length >= items[current].slot.sets ? 'btn btn--primary' : 'btn btn--secondary'}
            style={{ flex: 1 }}
            onClick={() => go(current + 1)}
          >
            {current + 1 < finisherIndex ? 'Nästa övning' : 'Till finishern'}
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={() => (loggedWork < plannedWork ? setConfirmEnd(true) : end())}>
            Avsluta
          </button>
        )}
      </div>

      <Section>
        {!confirmEnd ? (
          <button type="button" className="link-btn" onClick={() => setConfirmEnd(true)}>
            Avsluta eller avbryt passet
          </button>
        ) : (
          <div className="notice">
            <p>
              {loggedWork === 0
                ? 'Inga set är loggade. Avbryter du sparas ingenting och passet står kvar på tur.'
                : `${loggedWork} av ${plannedWork} set är loggade. Det räcker gott – avsluta när du vill.`}
            </p>
            <div className="stack" style={{ marginTop: 'var(--s-3)' }}>
              {loggedWork > 0 && (
                <button type="button" className="btn btn--primary btn--block" onClick={end}>
                  Avsluta och spara
                </button>
              )}
              <button
                type="button"
                className={loggedWork > 0 ? 'btn btn--ghost' : 'btn btn--primary btn--block'}
                onClick={async () => {
                  await discardWorkout(workout.id!)
                  window.location.hash = href('hem')
                }}
              >
                {loggedWork > 0 ? 'Släng passet' : 'Avbryt passet'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirmEnd(false)}>
                Fortsätt träna
              </button>
            </div>
          </div>
        )}
      </Section>

      <RestBar
        rest={state.rest}
        onAdjust={(d) => state.rest && patchActive({ rest: { endsAt: Math.max(Date.now(), state.rest.endsAt + d * 1000), total: Math.max(15, state.rest.total + d) } })}
        onSkip={() => patchActive({ rest: null })}
      />
    </div>
  )
}

/* ---------- En övning under passet ---------- */

function omit<T>(o: Record<string, T>, k: string): Record<string, T> {
  const copy = { ...o }
  delete copy[k]
  return copy
}

function defaultReps(target: Target, slot: Slot, i: number) {
  if (target.kind === 'increase' || target.kind === 'reduce' || target.kind === 'first' || target.kind === 'restart') return slot.repMin
  return target.lastReps[i] ?? slot.repMin
}

function ExerciseLogger({ item, workout, state, mine, allSets, profile }: { item: Item; workout: Workout; state: ActiveState; mine: SetLog[]; allSets: SetLog[]; profile: Profile }) {
  const { slot, exercise: ex, target, index } = item
  const bodyweight = bodyweightLoad(ex)
  const step = stepFor(ex, profile)
  const baseKg = target.kg ?? target.lastKg ?? 0
  const warmups = useMemo(() => warmupSets(ex, target.kg, profile), [ex, target.kg, profile])
  const [drafts, setDrafts] = useState<Record<string, SetValues>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [swapOpen, setSwapOpen] = useState(false)
  const [pb, setPb] = useState<{ kg: number; reps: number; from: number; to: number } | null>(null)

  const logged = (warm: boolean, i: number) => mine.find((s) => s.warmup === warm && s.setIndex === i)
  const keyOf = (warm: boolean, i: number) => `${warm ? 'w' : 's'}${i}`
  const valuesOf = (warm: boolean, i: number): SetValues => {
    const k = keyOf(warm, i)
    if (drafts[k]) return drafts[k]
    const l = logged(warm, i)
    if (l) return { kg: l.kg, reps: l.reps, rir: l.rir }
    if (warm) return { kg: warmups[i].kg, reps: warmups[i].reps, rir: null }
    return { kg: bodyweight ? 0 : baseKg, reps: defaultReps(target, slot, i), rir: null }
  }

  // Första ologgade arbetsset är öppet om inget annat valts
  const firstOpen = Array.from({ length: slot.sets }, (_, i) => i).find((i) => !logged(false, i))
  const openKey = open ?? (firstOpen != null ? keyOf(false, firstOpen) : null)

  const change = (warm: boolean, i: number, patch: Partial<SetValues>) => {
    setDrafts((d) => {
      const next = { ...d, [keyOf(warm, i)]: { ...valuesOf(warm, i), ...patch } }
      // Ändrad vikt följer med till kommande ologgade set
      if (!warm && patch.kg != null) for (let j = i + 1; j < slot.sets; j++) if (!logged(false, j)) next[keyOf(false, j)] = { ...valuesOf(false, j), ...(next[keyOf(false, j)] ?? {}), kg: patch.kg }
      return next
    })
  }

  const toggle = async (warm: boolean, i: number) => {
    const k = keyOf(warm, i)
    const existing = logged(warm, i)
    const v = valuesOf(warm, i)
    if (existing) {
      if (drafts[k]) {
        // Ändring av redan loggat set
        await db.sets.update(existing.id!, { kg: v.kg, reps: v.reps, rir: v.rir })
        setDrafts((d) => omit(d, k))
        setOpen(null)
      } else {
        await db.sets.delete(existing.id!)
      }
      return
    }
    await db.sets.add({
      workoutId: workout.id!,
      exerciseId: ex.id,
      slotIndex: index,
      setIndex: i,
      date: workout.date,
      kg: v.kg,
      reps: v.reps,
      rir: v.rir,
      warmup: warm,
      doneAt: Date.now(),
    })
    setDrafts((d) => omit(d, k))
    setOpen(null)
    if (warm) return

    // Personbästa: jämför med tidigare pass och med det bästa hittills i dag
    if (!bodyweight) {
      const prior = bestBefore(ex.id, allSets.filter((s) => s.workoutId !== workout.id), workout.id!)
      const bestToday = mine.filter((s) => !s.warmup).reduce((b, s) => Math.max(b, e1rm(s.kg, s.reps)), 0)
      const val = e1rm(v.kg, v.reps)
      if (prior > 0 && val > Math.max(prior, bestToday) + 0.01) setPb({ kg: v.kg, reps: v.reps, from: Math.max(prior, bestToday), to: val })
    }

    // Vila startar automatiskt efter arbetsset, utom efter sista setet i sista övningen
    const rest = restFor(ex, profile)
    const lastOfAll = index === activeSlots(SESSION_BY_ID[workout.sessionId], workout.place, profile.equipment, !!workout.short).length - 1 && i === slot.sets - 1
    if (rest > 0 && !lastOfAll) await patchActive({ rest: { endsAt: Date.now() + rest * 1000, total: rest } })
  }

  const swaps = swapOptions(SESSION_BY_ID[workout.sessionId].slots[index], workout.place, profile.equipment)

  return (
    <section className="logger">
      <div className="logger-head">
        <div>
          <a className="logger-name" href={href('ovningar', ex.id)}>
            {ex.name}
          </a>
          <p className="today-sub">
            {repLabel(slot)}
            {target.kg != null && !bodyweight && ` · mål ${kg(target.kg)} kg`}
          </p>
        </div>
        {swaps.length > 1 && (
          <button type="button" className="btn btn--ghost" onClick={() => setSwapOpen((o) => !o)} aria-expanded={swapOpen}>
            <ArrowsLeftRight size={18} aria-hidden /> Byt
          </button>
        )}
      </div>

      {swapOpen && (
        <div className="swap">
          <p className="small muted">Maskinen upptagen? Välj ett likvärdigt alternativ.</p>
          <div className="rows">
            {swaps.map((s) => (
              <button
                key={s.id}
                type="button"
                className="row"
                aria-current={s.id === ex.id}
                onClick={() => {
                  const def = resolveSlot(SESSION_BY_ID[workout.sessionId].slots[index], workout.place, profile.equipment)
                  const nextSwaps = { ...state.swaps }
                  if (s.id === def.id) delete nextSwaps[index]
                  else nextSwaps[index] = s.id
                  patchActive({ swaps: nextSwaps })
                  setSwapOpen(false)
                }}
              >
                <span className="row-main">
                  <span className="row-title">{s.name}</span>
                  <span className="row-sub" style={{ display: 'block' }}>
                    {s.primary.join(', ')}
                  </span>
                </span>
                {s.id === ex.id && <span className="tag">Vald</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className={target.kind === 'increase' ? 'carousel-msg carousel-msg--up' : 'carousel-msg'}>
        {target.message}{' '}
        {target.kind === 'levelup' && target.harder && <LadderButton from={ex} to={target.harder} label={(n) => `Byt till ${n.toLowerCase()}`} />}
      </p>
      {effortText(ex, isIntroWeek(programPosition(profile.startDate, workout.date).week)) && (
        <p className="card-effort">{effortText(ex, isIntroWeek(programPosition(profile.startDate, workout.date).week))}</p>
      )}

      {pb && <PbBanner kgValue={pb.kg} reps={pb.reps} from={pb.from} to={pb.to} />}

      {warmups.length > 0 && (
        <div className="setgroup">
          <h3 className="label">Uppvärmning</h3>
          {warmups.map((_, i) => (
            <SetRow
              key={keyOf(true, i)}
              index={i}
              warmup
              bodyweight={false}
              values={valuesOf(true, i)}
              done={!!logged(true, i)}
              expanded={open === keyOf(true, i)}
              step={step}
              onExpand={() => setOpen(keyOf(true, i))}
              onChange={(p) => change(true, i, p)}
              onToggle={() => toggle(true, i)}
            />
          ))}
        </div>
      )}

      <div className="setgroup">
        <h3 className="label">Arbetsset</h3>
        {Array.from({ length: slot.sets }, (_, i) => (
          <SetRow
            key={keyOf(false, i)}
            index={i}
            bodyweight={bodyweight}
            values={valuesOf(false, i)}
            done={!!logged(false, i)}
            expanded={openKey === keyOf(false, i)}
            step={step}
            onExpand={() => setOpen(keyOf(false, i))}
            onChange={(p) => change(false, i, p)}
            onToggle={() => toggle(false, i)}
          />
        ))}
      </div>
    </section>
  )
}

/* ---------- Finisher ---------- */

function FinisherView({ place, profile, done }: { place: Place; profile: Profile; done: boolean }) {
  const ex = resolveFinisher(place, profile.equipment)
  return (
    <section className="logger">
      <div className="logger-head">
        <div>
          <span className="label">Valfri avslutning · 6–8 min</span>
          <a className="logger-name" href={href('ovningar', ex.id)}>
            {ex.name}
          </a>
        </div>
      </div>
      <ol className="steps">
        {ex.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <div style={{ marginTop: 'var(--s-4)' }}>
        <IntervalTimer />
      </div>
      <div className="rows" style={{ marginTop: 'var(--s-4)' }}>
        <button type="button" className="check-row-btn" role="checkbox" aria-checked={done} onClick={() => patchActive({ finisherDone: !done })}>
          <span className="check-box" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <span className="row-title">Finishern klar</span>
        </button>
      </div>
    </section>
  )
}

/* ======================= Sammanfattning ======================= */

function SummaryView({ workout, sets, workouts }: { workout: Workout; sets: SetLog[]; workouts: Workout[] }) {
  const s = summarize(workout, sets)
  const session = SESSION_BY_ID[workout.sessionId]
  const mine = sets.filter((x) => x.workoutId === workout.id && !x.warmup)
  const byEx = new Map<string, SetLog[]>()
  for (const x of mine) byEx.set(x.exerciseId, [...(byEx.get(x.exerciseId) ?? []), x])
  const next = nextSession(workouts.filter((w) => w.endedAt).length)

  return (
    <>
      <a className="btn btn--ghost" href={href('pass')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        Pass
      </a>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        Pass {session.id} – {session.title}
      </h1>
      <p className="today-sub">
        {dateLabel(workout.date)} · {workout.place === 'hemma' ? 'Hemma' : 'Gym'}
      </p>

      <div className="kpis" style={{ marginTop: 'var(--s-4)' }}>
        <div className="kpi">
          <div className="label">Tid</div>
          <div className="kpi-value">
            <CountUp value={s.minutes} />
            <span className="kpi-unit">min</span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Volym</div>
          <div className="kpi-value">
            <CountUp value={s.volume / 1000} decimals={1} />
            <span className="kpi-unit">ton</span>
          </div>
        </div>
        <div className="kpi">
          <div className="label">Set</div>
          <div className="kpi-value">
            <CountUp value={s.workSets} />
          </div>
        </div>
      </div>

      {s.pbs.length > 0 && (
        <Section title="Personbästa">
          {s.pbs.map((p) => (
            <div className="pb" key={p.exerciseId}>
              <span className="label">{EXERCISES[p.exerciseId]?.name}</span>
              <div className="pb-row">
                <span className="pb-main num">
                  {kg(p.kg)} kg × {p.reps}
                </span>
                <span className="pb-e1rm">
                  uppskattat 1RM <CountUp className="num" value={p.e1rm} decimals={1} /> kg
                </span>
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section title="Övningar">
        <div className="rows">
          {[...byEx.entries()].map(([id, list]) => {
            const ex = EXERCISES[id]
            const bw = ex ? bodyweightLoad(ex) : false
            return (
              <Row
                key={id}
                href={href('ovningar', id)}
                title={ex?.name ?? id}
                sub={bw ? `${list.map((x) => x.reps).join(' · ')} lyft` : `${kg(Math.max(...list.map((x) => x.kg)))} kg × ${list.map((x) => x.reps).join(' · ')}`}
              />
            )
          })}
        </div>
      </Section>

      <Section title="Nästa gång">
        <p>
          Pass {next.id} – {next.title} <span className="muted">· {next.focus}</span>
        </p>
        <a className="btn btn--primary btn--block" href={href('hem')} style={{ marginTop: 'var(--s-4)' }}>
          Till startsidan
        </a>
      </Section>
    </>
  )
}
