import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@phosphor-icons/react'
import { GoalTrack, Sparkline, WeekBlocks, WeekColumns } from '../components/charts'
import { Row, Section, Segmented, formatNumber } from '../components/ui'
import type { Place } from '../data/types'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { addDays, daysBetween, today } from '../logic/dates'
import { isDeloadWeek, nextSession, programPosition, repLabel, resolveSlot } from '../logic/program'
import { rollingAverage, weekStreak, weeklyCounts, weeklyRate } from '../logic/stats'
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
  const thisWeek = weeks[weeks.length - 1]?.count ?? 0
  const { streak, frozen } = weekStreak(weeks, goal)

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

      {/* Veckomål och streak */}
      <div className="panel-pair">
        <div className="panel">
          <div className="label">Veckomål</div>
          <div className="big-value big-value--md">
            {thisWeek}/{goal}
            <span className="kpi-unit">pass</span>
          </div>
          <WeekBlocks done={Math.min(thisWeek, goal)} goal={goal} />
        </div>
        <div className="panel">
          <div className="label">Streak</div>
          <div className="big-value big-value--md">
            {streak}
            <span className="kpi-unit">{streak === 1 ? 'vecka' : 'veckor'}</span>
          </div>
          <WeekColumns weeks={weeks} goal={goal} frozen={frozen} />
        </div>
      </div>

      <Section
        title="Dagens pass"
        action={
          <Segmented<Place>
            label="Var tränar du?"
            value={place}
            onChange={setPlace}
            options={[
              { value: 'gym', label: 'Gym' },
              { value: 'hemma', label: 'Hemma' },
            ]}
          />
        }
      >
        <h1 className="page-title">
          Pass {session.id} – {session.title}
        </h1>
        <p className="small muted">
          {session.focus}
          {deload && ' · deloadvecka: samma vikter, halva antalet set'}
        </p>
        <div className="rows" style={{ marginTop: 'var(--s-4)' }}>
          {session.slots.map((slot, i) => {
            const ex = resolveSlot(slot, place, profile.equipment)
            const start = profile.startWeights?.[ex.id]
            return (
              <Row
                key={i}
                href={href('ovningar', ex.id)}
                title={ex.name}
                sub={start ? `Start ${formatNumber(start, start % 1 ? 1 : 0)} kg` : ex.primary.join(', ')}
                end={<span className="row-num">{repLabel(deload ? { ...slot, sets: Math.ceil(slot.sets / 2) } : slot)}</span>}
              />
            )
          })}
        </div>
        <div style={{ marginTop: 'var(--s-5)' }}>
          <button type="button" className="btn btn--primary btn--block" disabled>
            Starta pass
          </button>
          <p className="small muted" style={{ marginTop: 'var(--s-2)', textAlign: 'center' }}>
            Passloggningen kopplas in i en kommande version.
          </p>
        </div>
      </Section>
    </>
  )
}
