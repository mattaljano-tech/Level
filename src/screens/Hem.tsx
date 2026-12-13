import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Pause, Play } from '@phosphor-icons/react'
import { GoalTrack, Sparkline, WeekBlocks, WeekColumns } from '../components/charts'
import { MoodSheet, ProteinCheck, SwipeDeck, WeighIn, moodOf, saveMood } from '../components/home'
import { Kpi, Section, Segmented, Wordmark, formatNumber } from '../components/ui'
import { SpotifyMini } from '../components/spotify'
import { IntervalTimer, RestBar } from '../components/workout'
import { SESSION_BY_ID } from '../data/program'
import { MOBILITY_KEY, type MobilityLog } from '../data/mobility'
import type { Place } from '../data/types'
import { db, type Daily, type Workout } from '../db/db'
import { useNow } from '../hooks/useNow'
import { useWakeLock } from '../hooks/useWakeLock'
import { useLive } from '../hooks/useLive'
import { addDays, daysBetween, today, weekStart } from '../logic/dates'
import { isDeloadWeek, nextSession, programPosition, resolveFinisher } from '../logic/program'
import { isLowForm, proteinRange, type Overrides } from '../logic/progression'
import { formatClock, summarize } from '../logic/session'
import { buildItems, completeItem, logMissing, logSet, type PbResult, type TrainItem } from '../logic/training'
import { doneHighlights, weekSummary } from '../logic/highlights'
import { rollingAverage, tooFastTwoWeeks, weekStreak, weeklyCounts, weeklyRate } from '../logic/stats'
import { ACTIVE_KEY, discardWorkout, elapsedMs, finishWorkout, patchActive, pauseWorkout, resumeWorkout, startWorkout, type ActiveState } from '../logic/active'
import { useProfile } from '../profile'
import { href } from '../router'
import { HomeNotice, WeekSummaryLine } from '../components/notices'
import { clearPlan, patchPlan, usePlan } from '../coach/plan'
import { FEEL_KEY } from '../coach/keys'

const WINDOW = 28
const STREAK_WEEKS = 8

/** Viktförändring i klarspråk */
function rateText(rate: number | null) {
  if (rate == null) return 'Väg dig några dagar så syns trenden'
  const v = formatNumber(Math.abs(rate), 1)
  if (Math.abs(rate) < 0.05) return 'Oförändrad senaste veckan'
  return rate < 0 ? `Ner ${v} kg senaste veckan` : `Upp ${v} kg senaste veckan`
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}

/** Startsidan glider in en gång per gång appen öppnas – inte varje gång man byter flik */
let entered = false

export function Hem() {
  const profile = useProfile()
  const [animate] = useState(() => !entered && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    entered = true
  }, [])
  const cx = (base: string, _i: number) => (animate ? `${base} enter` : base)
  const vi = (i: number) => (animate ? ({ '--i': i } as CSSProperties) : undefined)
  const [place, setPlace] = useState<Place>('gym')
  const now = today()

  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const workouts = useLive(() => db.workouts.toArray(), []) ?? []
  const sets = useLive(() => db.sets.toArray(), []) ?? []
  const daily = useLive(() => db.daily.get(now), [now])
  const lightWeeks = (useLive(() => db.kv.get('lightWeeks'), [])?.value as string[] | undefined) ?? []
  const [askMood, setAskMood] = useState(false)
  // Kortpass: valet gäller tills passet startar, sedan är det passets eget
  const [shortPick, setShortPick] = useState(false)
  // Det du valt via coachen innan passet (kortpass, plats, byten) gäller tills passet startar
  const plan = usePlan()
  // Ökas när man trycker på "Din vikt" överst – öppnar vägningen direkt
  const [weighSignal, setWeighSignal] = useState(0)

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

  const tooFast = tooFastTwoWeeks(series)
  const todayWeigh = weighins.find((w) => w.date === now)
  const lastWeigh = [...weighins].sort((a, b) => b.date.localeCompare(a.date))[0]

  /* Kondition denna vecka */
  const cardio = useLive(() => db.cardio.toArray(), []) ?? []
  const weekStartDate = weekStart(now)
  const cardioWeek = cardio.filter((c) => c.date >= weekStartDate)
  const cardioMin = cardioWeek.reduce((m, c) => m + c.minutes, 0)
  const mobilityLog = (useLive(() => db.kv.get(MOBILITY_KEY), [])?.value as MobilityLog[] | undefined) ?? []
  const mobilityWeek = mobilityLog.filter((l) => l.date >= weekStartDate).length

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

  /* ---------- Dagens pass – tränas direkt här ---------- */
  const formDone = daily?.sleep != null && daily?.energy != null
  const overrides = (useLive(() => db.kv.get('weightOverrides'), [])?.value as Overrides | undefined) ?? {}
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const activeW = active ? workouts.find((w) => w.id === active.workoutId) : undefined
  const endedToday = workouts.filter((w) => w.endedAt && w.date === now).sort((a, b) => b.endedAt! - a.endedAt!)[0]
  const [another, setAnother] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [pbs, setPbs] = useState<Record<string, PbResult>>({})
  const clockNow = useNow(1000, !!activeW)
  useWakeLock(!!activeW)
  useEffect(() => {
    if (activeW || !plan) return
    if (plan.place) setPlace(plan.place)
    if (plan.short != null) setShortPick(plan.short)
  }, [plan, activeW])

  const trainSession = activeW ? SESSION_BY_ID[activeW.sessionId] : session
  const trainPlace = activeW?.place ?? place
  const trainDeload = activeW?.deload ?? deload
  const trainShort = activeW ? !!activeW.short : shortPick
  // Kändes förra passet tungt håller appen vikterna nästa pass – om du inte säger att du är pigg idag
  const feel = useLive(() => db.kv.get(FEEL_KEY), [])?.value as Record<number, string> | undefined
  const lastEnded = workouts.filter((w) => w.endedAt).sort((a, b) => b.endedAt! - a.endedAt!)[0]
  const heavyHold = !activeW && !!lastEnded?.id && feel?.[lastEnded.id] === 'tungt' && moodOf(daily) !== 'pigg'
  const lowForm = activeW ? isLowForm({ date: activeW.date, sleep: activeW.sleep ?? undefined, energy: activeW.energy ?? undefined }) || !!activeW.hold : isLowForm(daily) || heavyHold
  const items = buildItems({
    session: trainSession,
    place: trainPlace,
    profile,
    history: sets.filter((s) => s.workoutId !== activeW?.id),
    overrides,
    swaps: active?.swaps ?? plan?.swaps ?? {},
    lowForm,
    deload: trainDeload,
    short: trainShort,
  })
  const mine = activeW ? sets.filter((s) => s.workoutId === activeW.id) : []
  const deckIndex = active ? Math.min(active.current, items.length) : 0
  const loggedFor = (item: TrainItem) => Array.from({ length: item.slot.sets }, (_, i) => mine.find((s) => s.slotIndex === item.index && s.setIndex === i && !s.warmup))
  const pbKey = (item: TrainItem) => `${activeW?.id}-${item.index}`

  /** Passet startar av sig självt första gången något loggas */
  const ensureWorkout = async (dailyNow: Daily | undefined = daily): Promise<{ w: Workout; st: ActiveState }> => {
    if (activeW && active) return { w: activeW, st: active }
    const id = await startWorkout(session.id, place, deload, dailyNow, shortPick)
    if (heavyHold) await db.workouts.update(id, { hold: true })
    if (plan?.swaps && Object.keys(plan.swaps).length) await patchActive({ swaps: plan.swaps })
    clearPlan()
    const w = (await db.workouts.get(id))!
    const st = (await db.kv.get(ACTIVE_KEY))!.value as ActiveState
    return { w, st }
  }

  const tapSet = async (item: TrainItem, i: number) => {
    const { w } = await ensureWorkout()
    const all = await db.sets.toArray()
    const pb = await logSet({ workout: w, item, setIndex: i, values: item.planned[i], allSets: all, profile, startRest: true })
    if (pb) setPbs((p) => ({ ...p, [`${w.id}-${item.index}`]: pb }))
  }

  const doneItem = async (item: TrainItem, fill: boolean) => {
    const { w, st } = await ensureWorkout()
    const all = await db.sets.toArray()
    const pb = await completeItem({ workout: w, item, mine: all.filter((s) => s.workoutId === w.id), allSets: all, profile, state: st, fill })
    if (pb) setPbs((p) => ({ ...p, [`${w.id}-${item.index}`]: pb }))
  }

  /** Omarkerade set loggas som gjorda, utan att gå vidare (användaren vill ändra antalet lyft först) */
  const fillItem = async (item: TrainItem) => {
    const { w } = await ensureWorkout()
    const all = await db.sets.toArray()
    const pb = await logMissing({ workout: w, item, mine: all.filter((s) => s.workoutId === w.id), allSets: all, profile })
    if (pb) setPbs((p) => ({ ...p, [`${w.id}-${item.index}`]: pb }))
  }

  const endWorkout = async () => {
    if (!activeW) return
    await finishWorkout(activeW.id!)
    setAnother(false)
    window.scrollTo({ top: 0 })
  }

  const finisher = resolveFinisher(trainPlace, profile.equipment)
  const summary = endedToday ? summarize(endedToday, sets) : null
  const showDone = !activeW && !!endedToday && !another
  /** Fokusläge: allt som inte hör till passet göms medan det pågår */
  const focus = !!activeW
  const lastWeek = useMemo(() => weekSummary({ now, startDate: profile.startDate, workouts, sets, weighins }), [now, profile.startDate, workouts, sets, weighins])
  const highlights = useMemo(() => (endedToday ? doneHighlights(endedToday, sets) : []), [endedToday, sets])

  // Under passet göms menyn – den kommer tillbaka när man pausar (där finns också Avsluta)
  const hideNav = focus && !active?.pausedAt
  useEffect(() => {
    const root = document.documentElement
    if (hideNav) root.dataset.focus = '1'
    else delete root.dataset.focus
    return () => {
      delete root.dataset.focus
    }
  }, [hideNav])

  return (
    <>
      {/* Fokusläge under passet: bara klocka, kort, vila och musik */}
      {!focus && (
        <>
      <div className={cx('topline', 0)} style={vi(0)}>
        <Wordmark size={15} />
        <span>
          <strong className="num">Dag {day}</strong> · Vecka {week} · {profile.name}
          {deload && <span className="tag" style={{ marginLeft: 'var(--s-2)' }}>Återhämtningsvecka</span>}
        </span>
      </div>

      {/* Översikt på en rad, i klarspråk – passet ska synas direkt utan att scrolla */}
      <div className={cx('strip strip--two', 1)} style={vi(1)}>
        <button
          type="button"
          className="strip-cell"
          onClick={() => {
            setWeighSignal((n) => n + 1)
            scrollToId('vikt')
          }}
          aria-label={todayWeigh ? 'Ändra dagens vägning' : 'Väg dig'}
        >
          <span className="label">Din vikt</span>
          <span className="strip-value num">
            {avgNow == null ? '–' : formatNumber(avgNow, 1)}
            <span className="kpi-unit">kg</span>
          </span>
          <span className="strip-sub">{rateText(rate)}</span>
        </button>
        <button type="button" className="strip-cell" onClick={() => scrollToId('veckor')} aria-label="Visa veckor">
          <span className="label">Den här veckan</span>
          <span className="strip-value num">
            {thisWeek}
            <span className="kpi-unit">av {goal} pass</span>
          </span>
          <WeekBlocks done={thisWeek} goal={goal} />
        </button>
      </div>

        </>
      )}

      {/* Dagens pass – här tränar du: tryck på set, svep vänster när övningen är klar */}
      <section className={focus ? 'section today-section today-section--focus' : cx('section today-section', 2)} style={focus ? undefined : vi(2)}>
        {showDone && summary ? (
          <div className="done-card">
            <Wordmark size={96} className="watermark done-mark" />
            <span className="label">Pass {done} klart{thisWeek > 0 ? ` · ${thisWeek} av ${goal} den här veckan` : ''}</span>
            <h1 className="finale-title" style={{ marginTop: 'var(--s-1)' }}>
              Bra jobbat, {profile.name}
            </h1>
            {highlights.length > 0 ? (
              <ul className="done-highlights">
                {highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            ) : (
              <p className="done-lead">Nu har appen något att jämföra med. Nästa gång ser du hur du ligger till.</p>
            )}
            <div className="kpis">
              <Kpi label="Tid" value={String(summary.minutes)} unit="min" />
              <Kpi label="Set" value={String(summary.workSets)} />
              {summary.pbs.length > 0 && <Kpi label="Personbästa" value={String(summary.pbs.length)} accent />}
            </div>
            <p className="small muted" style={{ marginTop: 'var(--s-3)' }}>
              Nästa gång: {session.title.toLowerCase()}. Vila, ät protein och sov gott.
            </p>
            <div className="wedit-actions" style={{ marginTop: 'var(--s-3)' }}>
              <a className="link-btn" href={href('pass', `klar/${endedToday!.id}`)}>
                Hela sammanfattningen
              </a>
              <button type="button" className="link-btn" onClick={() => setAnother(true)}>
                Kör nästa pass ändå
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="today-head">
              <div>
                <h1 className="today-title">Idag: {trainSession.title}</h1>
                <p className="today-sub">
                  {items.length} övningar · ca {Math.round(items.length * (trainShort ? 6 : 10))} minuter{trainShort ? ' · kortversion' : ''}
                  {activeW && ` · ${activeW.place === 'hemma' ? 'hemma' : 'gym'}`}
                  {trainDeload && ' · lättare vecka'}
                  {lowForm && (heavyHold || activeW?.hold ? ' · samma vikter som sist, förra passet var tungt' : ' · ta det lugnt idag')}
                </p>
              </div>
              {!activeW && (
                <Segmented<Place>
                  label="Var tränar du?"
                  value={place}
                  onChange={(v) => {
                    setPlace(v)
                    patchPlan({ place: v, swaps: undefined })
                  }}
                  options={[
                    { value: 'gym', label: 'Gym' },
                    { value: 'hemma', label: 'Hemma' },
                  ]}
                />
              )}
            </div>

            {activeW ? (
              <>
                <div className={active?.pausedAt ? 'today-status today-status--paused' : 'today-status'}>
                  <button
                    type="button"
                    className="pause-btn"
                    aria-label={active?.pausedAt ? 'Fortsätt passet' : 'Pausa passet'}
                    aria-expanded={!!active?.pausedAt}
                    onClick={() => (active?.pausedAt ? resumeWorkout() : pauseWorkout())}
                  >
                    {active?.pausedAt ? <Play size={16} weight="fill" aria-hidden /> : <Pause size={16} weight="fill" aria-hidden />}
                  </button>
                  <span className="today-status-clock">
                    <span className="label">{active?.pausedAt ? 'Pausat' : 'Pågår'}</span> <span className="num">{formatClock(elapsedMs(activeW.startedAt, active, clockNow))}</span>
                  </span>
                  <a className="link-btn" href={href('pass')}>
                    Uppvärmning och detaljer
                  </a>
                </div>
                {active?.pausedAt && (
                  <div className="pause-menu">
                    <button type="button" className="btn btn--primary btn--block" onClick={() => resumeWorkout()}>
                      Fortsätt
                    </button>
                    <button type="button" className="btn btn--secondary btn--block" onClick={endWorkout}>
                      Avsluta passet
                    </button>
                    {!confirmDiscard ? (
                      <button type="button" className="link-btn" onClick={() => setConfirmDiscard(true)}>
                        Släng passet
                      </button>
                    ) : (
                      <div className="notice">
                        <p>Allt du har loggat i det här passet tas bort, och passet står kvar på tur.</p>
                        <div className="wedit-actions" style={{ marginTop: 'var(--s-2)' }}>
                          <button type="button" className="link-btn" onClick={() => setConfirmDiscard(false)}>
                            Behåll
                          </button>
                          <button
                            type="button"
                            className="btn btn--secondary deck-done-btn"
                            onClick={async () => {
                              await discardWorkout(activeW.id!)
                              setConfirmDiscard(false)
                            }}
                          >
                            Släng
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Dagsformen frågas här, med ett tryck – inte som en egen sektion på startsidan */}
                <button type="button" className="btn btn--primary btn--block btn--start" style={{ marginTop: 'var(--s-4)' }} onClick={() => (formDone ? ensureWorkout() : setAskMood(true))}>
                  Starta passet
                </button>
                <button type="button" className="link-btn short-toggle" aria-pressed={shortPick} onClick={() => {
                    setShortPick(!shortPick)
                    patchPlan({ short: !shortPick })
                  }}>
                  {shortPick ? (
                    <>
                      Kortversion vald – 2 set per övning, ingen avslutning. <span className="short-undo">Ångra</span>
                    </>
                  ) : (
                    'Ont om tid? Kör en kortversion, ca 30 min'
                  )}
                </button>
                {askMood && (
                  <MoodSheet
                    onPick={async (m) => {
                      const d = await saveMood(now, m)
                      setAskMood(false)
                      await ensureWorkout(d)
                    }}
                    onSkip={async () => {
                      setAskMood(false)
                      await ensureWorkout()
                    }}
                    onClose={() => setAskMood(false)}
                  />
                )}
              </>
            )}

            <SwipeDeck
              preview={!activeW}
              items={items}
              index={deckIndex}
              loggedFor={loggedFor}
              pbFor={(item) => pbs[pbKey(item)] ?? null}
              onDone={doneItem}
              onFill={fillItem}
              onBack={() => patchActive({ current: Math.max(0, deckIndex - 1) })}
              onTapSet={tapSet}
              onEditSet={(item, i, patch) => {
                const l = loggedFor(item)[i]
                if (l) db.sets.update(l.id!, patch)
              }}
              onRemoveSet={(item, i) => {
                const l = loggedFor(item)[i]
                if (l) db.sets.delete(l.id!)
              }}
              finale={
                trainShort ? (
                  <div className="finale">
                    <span className="label">Kortversion</span>
                    <p className="finale-title" style={{ marginTop: 'var(--s-1)' }}>
                      Alla övningar klara
                    </p>
                    <p className="small muted" style={{ margin: 'var(--s-2) 0 var(--s-4)' }}>
                      Ingen avslutning idag – ett kort pass är mycket bättre än inget.
                    </p>
                    <button type="button" className="btn btn--primary btn--block" onClick={endWorkout}>
                      Avsluta passet
                    </button>
                  </div>
                ) : (
                <div className="finale">
                  <span className="label">Valfri avslutning · 6–8 min</span>
                  <a className="finale-title" href={href('ovningar', finisher.id)} style={{ display: 'block', textDecoration: 'none', marginTop: 'var(--s-1)' }}>
                    {finisher.name}
                  </a>
                  <p className="small muted" style={{ margin: 'var(--s-2) 0 var(--s-4)' }}>
                    {finisher.steps[0]} Valfri – hoppa över om du är nöjd.
                  </p>
                  <IntervalTimer />
                  <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 'var(--s-4)' }} onClick={endWorkout}>
                    Avsluta passet
                  </button>
                </div>
                )
              }
            />
          </>
        )}
      </section>

      {!focus && (
        <>
      {/* Installera på hemskärmen eller säkerhetskopia – högst en rad, under passet så att Starta syns direkt */}
      <WeekSummaryLine summary={lastWeek} />
      <HomeNotice startedAt={profile.createdAt} />

      {/* Vikt: snitt, kurva och väg mot målet */}
      <div className={cx('panel panel--below', 3)} style={vi(3)} id="vikt">
        <div className="panel-head">
          <h2 className="label">Din vikt, 4 veckor</h2>
          <div className="panel-trend">
            {rate == null ? (
              <span>Kurvan syns när du har vägt dig några dagar</span>
            ) : (
              <>
                <strong>
                  <TrendIcon size={18} aria-hidden />
                  {rate > 0 ? '+' : rate < 0 ? '−' : ''}
                  {formatNumber(Math.abs(rate), 1)} kg/v
                </strong>
                <span>
                  lagom är {formatNumber(profile.startWeightKg * 0.005, 1)}–{formatNumber(profile.startWeightKg * 0.01, 1)} kg/v
                </span>
              </>
            )}
          </div>
        </div>
        {rawInWindow.length >= 3 && (
        <Sparkline
          label="Vikt, 7-dagarssnitt senaste 4 veckorna"
          domainX={[0, WINDOW - 1]}
          line={series.map((p) => ({ x: daysBetween(from, p.date), y: p.avg }))}
          dots={rawInWindow.map((w) => ({ x: daysBetween(from, w.date), y: w.kg }))}
        />
        )}
        <GoalTrack start={profile.startWeightKg} goal={profile.goalWeightKg} current={avgNow} />
        {tooFast && (
          <p className="notice" style={{ marginTop: 'var(--s-3)' }}>
            Du har gått ned mer än 1 % i veckan två veckor i rad. Det ökar risken att tappa muskler – ät gärna lite mer, särskilt protein. Lagom takt för dig är {formatNumber(profile.startWeightKg * 0.005, 1)}–{formatNumber(profile.startWeightKg * 0.01, 1)} kg i veckan.
          </p>
        )}
        <WeighIn key={todayWeigh?.kg ?? 'none'} date={now} todayKg={todayWeigh?.kg ?? null} lastKg={lastWeigh?.kg ?? null} openSignal={weighSignal} />
        <a className="link-btn panel-link" href={href('hem', 'kropp')}>
          Vikt och kropp – energi, midjemått och bilder
        </a>
      </div>

      {/* Veckan och streak – veckomålet är en bonus, aldrig ett krav */}
      <div className={cx('panel-pair panel-pair--single', 4)} style={vi(4)} id="veckor">
        <div className="panel">
          <div className="label">Veckor i rad</div>
          <div className="big-value big-value--md">
            {streak}
            <span className="kpi-unit">{streak === 1 ? 'vecka' : 'veckor'}</span>
          </div>
          <WeekColumns weeks={weeks} goal={goal} light={lightWeeks} />
        </div>
      </div>
      <div className={cx('week-actions', 4)} style={vi(4)}>
        <span>{isLight ? 'Lätt vecka – den räknas inte och pausar ingenting.' : thisWeek >= goal ? 'Veckomålet är nått.' : 'Ett pass räcker för att hålla igång veckan.'}</span>
        <button type="button" className="link-btn" onClick={toggleLight}>
          {isLight ? 'Ångra' : 'Lätt vecka'}
        </button>
      </div>


      <Section title="Utöver styrkan">
        <a className="row" href={href('pass', 'kondition')}>
          <span className="row-main">
            <span className="row-title">Kondition den här veckan</span>
            <span className="row-sub" style={{ display: 'block' }}>
              {cardioWeek.length === 0 ? '2–3 lugna pass à 30–45 min, gärna ett intervallpass' : `${cardioWeek.length} pass · lugnt tempo, prata i hela meningar`}
            </span>
          </span>
          <span className="row-end">
            <span className="row-num">{cardioMin} min</span>
            <span className="link-btn">Logga</span>
          </span>
        </a>
        <a className="row" href={href('hem', 'rorlighet')}>
          <span className="row-main">
            <span className="row-title">Rörlighet och balans</span>
            <span className="row-sub" style={{ display: 'block' }}>
              {mobilityWeek === 0 ? 'Tre korta pass på 7–9 minuter – höfter, axlar och balans' : `${mobilityWeek} pass den här veckan`}
            </span>
          </span>
          <span className="row-end">
            <span className="link-btn">Starta</span>
          </span>
        </a>
      </Section>

      <Section title="Kost">
        <ProteinCheck date={now} daily={daily} range={proteinRange(profile.goalWeightKg)} />
      </Section>

        </>
      )}

      <SpotifyMini />

      {active?.rest && <div style={{ height: 96 }} aria-hidden />}
      <RestBar
        rest={active?.rest ?? null}
        onAdjust={(d) => active?.rest && patchActive({ rest: { endsAt: Math.max(Date.now(), active.rest.endsAt + d * 1000), total: Math.max(15, active.rest.total + d) } })}
        onSkip={() => patchActive({ rest: null })}
      />
    </>
  )
}
