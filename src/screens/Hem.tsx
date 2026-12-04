import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@phosphor-icons/react'
import { GoalTrack, Sparkline, WeekBlocks, WeekColumns } from '../components/charts'
import { FormCheck, ProteinCheck, SwipeDeck } from '../components/home'
import { Section, Segmented, formatNumber } from '../components/ui'
import type { Place } from '../data/types'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { addDays, daysBetween, today } from '../logic/dates'
import { isDeloadWeek, nextSession, programPosition, resolveSlot } from '../logic/program'
import { computeTarget, isLowForm, proteinRange, sessionsFor, stepFor, type Overrides } from '../logic/progression'
import { rollingAverage, weekStreak, weeklyCounts, weeklyRate } from '../logic/stats'
import { ACTIVE_KEY, startWorkout, type ActiveState } from '../logic/active'
import { useProfile } from '../profile'
import { href } from '../router'

const WINDOW = 28
const STREAK_WEEKS = 8

export function Hem() {
  const profile = useProfile()
  const [place, setPlace] = useState<Place>('gym')
  const now = today()

  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const workouts = useLive(() => db.workouts.toArray(), []) ?? []
  const sets = useLive(() => db.sets.toArray(), []) ?? []
  const daily = useLive(() => db.daily.get(now), [now])
  const lightWeeks = (useLive(() => db.kv.get('lightWeeks'), [])?.value as string[] | undefined) ?? []
  const [editForm, setEditForm] = useState(false)

  const { day, week } = programPosition(profile.startDate, now)
  const done = workouts.filter((w) => w.endedAt).length
  const session = nextSession(done)
  const deload = isDeloadWeek(week)

  /* Vikt */
  const from = addDays(now, -(WINDOW - 1))
  const series = useMemo(() => rollingAverage(weighins, from, now), [weighins, from, now])
  const avgNow = series.length ? series[series.length - 1].avg : null
  const rate = weeklyRate(series)
  const rawInWindow = weighins.filter((w) => w.date >= from)
  const trend = rate == null ? null : rate < -0.05 ? 'down' : rate > 0.05 ? 'up' : 'flat'
  const TrendIcon = trend === 'down' ? ArrowDownRight : trend === 'up' ? ArrowUpRight : ArrowRight

  /* Veckor */
  const weeks = useMemo(() => weeklyCounts(workouts, now, STREAK_WEEKS), [workouts, now])
  const goal = profile.sessionsPerWeek
  const currentWeek = weeks[weeks.length - 1]
  const thisWeek = currentWeek?.count ?? 0
  const streak = weekStreak(weeks, lightWeeks)
  const isLight = !!currentWeek && lightWeeks.includes(currentWeek.start)
  const toggleLight = () => {
    if (!currentWeek) return
    const next = isLight ? lightWeeks.filter((w) => w !== currentWeek.start) : [...lightWeeks, currentWeek.start]
    db.kv.put({ key: 'lightWeeks', value: next })
  }

  /* Starta pass: med dagsform gjord startar passet direkt, annars visas dagsformen först */
  const activeWorkout = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const startPass = async () => {
    if (!activeWorkout) {
      await db.kv.put({ key: 'plannedPlace', value: place })
      if (formDone) await startWorkout(session.id, place, deload, daily)
    }
    window.location.hash = href('pass')
  }

  /* Hur långt du har kommit i dagens kortlek – sparas så det överlever omstart */
  const deckKey = `deck:${now}`
  const deckState = useLive(() => db.kv.get(deckKey), [deckKey])?.value as { session: string; done: number } | undefined
  const deckDone = deckState?.session === session.id ? deckState.done : 0
  const setDeckDone = (n: number) => db.kv.put({ key: deckKey, value: { session: session.id, done: n } })

  const overrides = (useLive(() => db.kv.get('weightOverrides'), [])?.value as Overrides | undefined) ?? {}

  /* Dagens övningar */
  const formDone = daily?.sleep != null && daily?.energy != null
  const lowForm = isLowForm(daily)
  const items = session.slots.map((slot) => {
    const exercise = resolveSlot(slot, place, profile.equipment)
    const s = deload ? { ...slot, sets: Math.ceil(slot.sets / 2) } : slot
    return {
      slot: s,
      exercise,
      step: stepFor(exercise, profile),
      target: computeTarget(exercise, slot, profile, sessionsFor(exercise.id, sets), { lowForm, deload, override: overrides[exercise.id] }),
    }
  })

  return (
    <>
      <div className="topline">
        <span>
          <strong className="num">Dag {day}</strong> · Vecka {week}
          {deload && <span className="tag" style={{ marginLeft: 'var(--s-2)' }}>Deload</span>}
        </span>
        <span>{profile.name}</span>
      </div>

      {/* Vikt: snitt, kurva och väg mot målet */}
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="label">Snitt 7 d</div>
            <div className="big-value">
              {avgNow == null ? '–' : formatNumber(avgNow, 1)}
              <span className="kpi-unit">kg</span>
            </div>
          </div>
          <div className="panel-trend">
            {rate == null ? (
              <span>Trend efter en veckas vägningar</span>
            ) : (
              <>
                <strong>
                  <TrendIcon size={18} aria-hidden />
                  {rate > 0 ? '+' : rate < 0 ? '−' : ''}
                  {formatNumber(Math.abs(rate), 1)} kg/v
                </strong>
                <span>
                  mål {formatNumber(profile.startWeightKg * 0.005, 1)}–{formatNumber(profile.startWeightKg * 0.01, 1)}
                </span>
              </>
            )}
          </div>
        </div>
        <Sparkline
          label="Vikt, 7-dagarssnitt senaste 4 veckorna"
          domainX={[0, WINDOW - 1]}
          line={series.map((p) => ({ x: daysBetween(from, p.date), y: p.avg }))}
          dots={rawInWindow.map((w) => ({ x: daysBetween(from, w.date), y: w.kg }))}
        />
        <GoalTrack start={profile.startWeightKg} goal={profile.goalWeightKg} current={avgNow} />
      </div>

      {/* Veckan och streak – veckomålet är en bonus, aldrig ett krav */}
      <div className="panel-pair">
        <div className="panel">
          <div className="label">Den här veckan</div>
          <div className="big-value big-value--md">
            {thisWeek}
            <span className="kpi-unit">pass</span>
          </div>
          <WeekBlocks done={thisWeek} goal={goal} />
        </div>
        <div className="panel">
          <div className="label">Veckor i rad</div>
          <div className="big-value big-value--md">
            {streak}
            <span className="kpi-unit">{streak === 1 ? 'vecka' : 'veckor'}</span>
          </div>
          <WeekColumns weeks={weeks} goal={goal} light={lightWeeks} />
        </div>
      </div>
      <div className="week-actions">
        <span>{isLight ? 'Lätt vecka – den räknas inte och pausar ingenting.' : thisWeek >= goal ? 'Veckomålet är nått.' : 'Ett pass räcker för att hålla igång veckan.'}</span>
        <button type="button" className="link-btn" onClick={toggleLight}>
          {isLight ? 'Ångra' : 'Lätt vecka'}
        </button>
      </div>

      {/* Dagens pass – kort rubrik, startknapp och kortleken */}
      <section className="section">
        <div className="today-head">
          <div>
            <h1 className="today-title">{session.title}</h1>
            <p className="today-sub">
              Pass {session.id} · {session.focus}
              {deload && ' · deload'}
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
        <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 'var(--s-4)' }} onClick={startPass}>
          {activeWorkout ? 'Fortsätt pass' : 'Starta pass'}
        </button>
        <SwipeDeck
          items={items}
          done={deckDone}
          onDone={() => setDeckDone(Math.min(items.length, deckDone + 1))}
          onUndo={() => setDeckDone(Math.max(0, deckDone - 1))}
        />
      </section>

      {!formDone || editForm ? (
        <Section title="Dagsform">
          <FormCheck key={now} date={now} daily={daily} />
          {editForm && formDone && (
            <button type="button" className="link-btn" onClick={() => setEditForm(false)}>
              Klar
            </button>
          )}
        </Section>
      ) : (
        <Section title="Dagsform">
          <div className="form-summary">
            <span>
              Sömn <strong className="num">{daily!.sleep}</strong> · Energi <strong className="num">{daily!.energy}</strong>
              {lowForm ? ' – håll vikterna idag, ingen stress.' : ''}
            </span>
            <button type="button" className="link-btn" onClick={() => setEditForm(true)}>
              Ändra
            </button>
          </div>
        </Section>
      )}

      <Section title="Kost">
        <ProteinCheck date={now} daily={daily} range={proteinRange(profile.goalWeightKg)} />
      </Section>
    </>
  )
}
