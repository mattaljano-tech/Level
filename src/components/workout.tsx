import { useEffect, useRef, useState } from 'react'
import { Check } from '@phosphor-icons/react'
import { parseNum } from './form'
import { CountUp, formatNumber } from './ui'
import { useNow } from '../hooks/useNow'
import { formatClock } from '../logic/session'
import { beep } from '../logic/sound'
import { useSettings } from '../settings'

const kg = (n: number) => formatNumber(n, n % 1 ? 1 : 0)

/* ---------- Stor stegare för vikt och reps ---------- */

export function Stepper({
  label,
  value,
  step,
  unit,
  decimals = 1,
  min = 0,
  onChange,
}: {
  label: string
  value: number
  step: number
  unit: string
  decimals?: number
  min?: number
  onChange: (v: number) => void
}) {
  const [text, setText] = useState(formatNumber(value, value % 1 ? decimals : 0))
  useEffect(() => {
    if (parseNum(text) !== value) setText(formatNumber(value, value % 1 ? decimals : 0))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const set = (n: number) => onChange(Math.max(min, Math.round(n * 100) / 100))
  return (
    <div className="stepper">
      <span className="label">{label}</span>
      <div className="stepper-row">
        <button type="button" className="stepper-btn" aria-label={`Minska ${label.toLowerCase()}`} onClick={() => set(value - step)}>
          −
        </button>
        <label className="stepper-value">
          <span className="sr-only">{label}</span>
          <input
            className="num"
            inputMode="decimal"
            value={text}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setText(e.target.value)
              const n = parseNum(e.target.value)
              if (n != null) onChange(Math.max(min, n))
            }}
          />
          <span className="stepper-unit">{unit}</span>
        </label>
        <button type="button" className="stepper-btn" aria-label={`Öka ${label.toLowerCase()}`} onClick={() => set(value + step)}>
          +
        </button>
      </div>
    </div>
  )
}

/* ---------- RIR ---------- */

export function RirPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="rir">
      <span className="label">Hur många lyft till hade du orkat?</span>
      <div className="seg seg--block" role="radiogroup" aria-label="Lyft kvar i tanken">
        {[0, 1, 2, 3, 4].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} className="num" onClick={() => onChange(value === n ? null : n)}>
            {n === 4 ? '4+' : n}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---------- Setrad ---------- */

export interface SetValues {
  kg: number
  reps: number
  rir: number | null
}

export function SetRow({
  index,
  values,
  done,
  warmup = false,
  bodyweight,
  expanded,
  step,
  onExpand,
  onChange,
  onToggle,
}: {
  index: number
  values: SetValues
  done: boolean
  warmup?: boolean
  bodyweight: boolean
  expanded: boolean
  step: number
  onExpand: () => void
  onChange: (v: Partial<SetValues>) => void
  onToggle: () => void
}) {
  const label = warmup ? `U${index + 1}` : String(index + 1)
  if (!expanded) {
    return (
      <div className={['setline', done && 'setline--done', warmup && 'setline--warm'].filter(Boolean).join(' ')}>
        <button type="button" className="setline-main" onClick={onExpand} aria-label={`Set ${label}, ändra`}>
          <span className="setline-idx num">{label}</span>
          <span className="setline-val num">
            {bodyweight ? '' : <>{kg(values.kg)} <span className="kpi-unit">kg</span> × </>}
            {values.reps}
            {bodyweight && <span className="kpi-unit"> lyft</span>}
          </span>
          {values.rir != null && !warmup && <span className="setline-rir">RIR {values.rir}</span>}
        </button>
        <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={`Set ${label} klart`} onClick={onToggle}>
          <span className="check-box">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
        </button>
      </div>
    )
  }
  return (
    <div className={warmup ? 'setcard setcard--warm' : 'setcard'}>
      <div className="setcard-head">
        <span className="label">{warmup ? `Uppvärmning ${index + 1}` : `Set ${index + 1}`}</span>
        {done && <span className="small muted">Loggat – ändra och tryck Spara</span>}
      </div>
      <div className={bodyweight ? 'setcard-grid setcard-grid--one' : 'setcard-grid'}>
        {!bodyweight && <Stepper label="Vikt" unit="kg" value={values.kg} step={step} onChange={(v) => onChange({ kg: v })} />}
        <Stepper label="Lyft" unit="st" value={values.reps} step={1} decimals={0} onChange={(v) => onChange({ reps: Math.round(v) })} />
      </div>
      {!warmup && <RirPicker value={values.rir} onChange={(v) => onChange({ rir: v })} />}
      <button type="button" className="btn btn--primary btn--block setcard-done" onClick={onToggle}>
        <Check size={22} weight="bold" aria-hidden /> {done ? 'Spara' : warmup ? 'Uppvärmning klar' : 'Klart set'}
      </button>
    </div>
  )
}

/* ---------- Vilotimer ---------- */

export function RestBar({ rest, onAdjust, onSkip }: { rest: { endsAt: number; total: number } | null; onAdjust: (deltaSec: number) => void; onSkip: () => void }) {
  const now = useNow(250, !!rest)
  const buzzed = useRef<number | null>(null)
  const { restSound } = useSettings()
  const remaining = rest ? rest.endsAt - now : 0
  const over = !!rest && remaining <= 0

  useEffect(() => {
    if (over && rest && buzzed.current !== rest.endsAt) {
      buzzed.current = rest.endsAt
      navigator.vibrate?.([120, 80, 120])
      // Bara om vilan precis tog slut – inte om man öppnar appen långt efteråt
      if (restSound && now - rest.endsAt < 5000) beep()
    }
  }, [over, rest, restSound, now])

  if (!rest) return null
  const pct = Math.max(0, Math.min(1, remaining / (rest.total * 1000)))
  return (
    <div className={over ? 'restbar restbar--over' : 'restbar'} role="timer" aria-live="off">
      <span className="restbar-fill" style={{ transform: `scaleX(${pct})` }} />
      <div className="restbar-row">
        <div>
          <div className="label">{over ? 'Vila klar' : 'Vila'}</div>
          <div className="restbar-time num">{over ? 'Kör nästa set' : formatClock(remaining)}</div>
        </div>
        <div className="restbar-actions">
          {!over && (
            <>
              <button type="button" className="restbar-btn num" onClick={() => onAdjust(-15)} aria-label="15 sekunder kortare">
                −15
              </button>
              <button type="button" className="restbar-btn num" onClick={() => onAdjust(15)} aria-label="15 sekunder längre">
                +15
              </button>
            </>
          )}
          <button type="button" className="restbar-btn" onClick={onSkip}>
            {over ? 'Stäng' : 'Hoppa över'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Personbästa ---------- */

export function PbBanner({ kgValue, reps, from, to }: { kgValue: number; reps: number; from: number; to: number }) {
  return (
    <div className="pb" role="status">
      <span className="label">Nytt personbästa</span>
      <div className="pb-row">
        <span className="pb-main num">
          {kg(kgValue)} kg × {reps}
        </span>
        <span className="pb-e1rm">
          uppskattat 1RM <CountUp className="num" value={to} decimals={1} key={`${from}-${to}`} /> kg
        </span>
      </div>
    </div>
  )
}

/* ---------- Intervalltimer för finishern ---------- */

export function IntervalTimer({ rounds = 7, workSec = 30, easySec = 30 }: { rounds?: number; workSec?: number; easySec?: number }) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const now = useNow(250, startedAt != null)
  const cycle = (workSec + easySec) * 1000
  const elapsed = startedAt ? now - startedAt : 0
  const done = startedAt != null && elapsed >= cycle * rounds
  const round = Math.min(rounds, Math.floor(elapsed / cycle) + 1)
  const inCycle = elapsed % cycle
  const hard = inCycle < workSec * 1000
  const left = hard ? workSec * 1000 - inCycle : cycle - inCycle
  const lastPhase = useRef<boolean | null>(null)
  const { restSound } = useSettings()

  useEffect(() => {
    if (startedAt == null || done) return
    if (lastPhase.current !== null && lastPhase.current !== hard) {
      navigator.vibrate?.(hard ? 200 : 80)
      // Högt pip = kör hårt, lågt pip = lugnt
      if (restSound) beep(hard ? [{ hz: 1175, ms: 260 }] : [{ hz: 660, ms: 160 }])
    }
    lastPhase.current = hard
  }, [hard, startedAt, done, restSound])

  if (startedAt == null) {
    return (
      <button type="button" className="btn btn--secondary btn--block" onClick={() => setStartedAt(Date.now())}>
        Starta intervaller
      </button>
    )
  }
  if (done) {
    return <p className="interval-done">Intervallerna är klara.</p>
  }
  return (
    <div className={hard ? 'interval interval--hard' : 'interval'}>
      <div className="label">
        Runda {round} av {rounds}
      </div>
      <div className="interval-phase">{hard ? 'Hårt' : 'Lätt'}</div>
      <div className="interval-time num">{formatClock(left)}</div>
      <button type="button" className="link-btn" onClick={() => setStartedAt(null)}>
        Avbryt
      </button>
    </div>
  )
}
