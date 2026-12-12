import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowsLeftRight, Barbell, CaretDown, CaretRight, FirstAid, House, Moon, Timer, ChatCircleDots, Lightning, Microphone, PaperPlaneRight, SpeakerHigh, SpeakerSlash, TrendUp, X } from '@phosphor-icons/react'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { today, weekStart } from '../logic/dates'
import { programPosition } from '../logic/program'
import { SESSION_BY_ID } from '../data/program'
import { ACTIVE_KEY, type ActiveState } from '../logic/active'
import { useProfile } from '../profile'
import { href, useRoute, type Route } from '../router'
import { pickNudge, PAGE_LABEL, QUICK, type CoachPage, type Nudge } from './nudges'
import { addLocal, retry, sendMessage, stop, useChat } from './chat'
import { getPlan, usePlan } from './plan'
import { parseReplies } from './suggestions'
import { LOCAL_CHIPS, runChip } from './actions'
import { FEEL_KEY } from './keys'
import { aiReady, markSeen, setCoachAi, useCoachPrefs } from './store'
import { canListen, canSpeak, stopSpeaking, useDictation } from './voice'
import { V_PATH, V_VIEWBOX } from './vmark'
import { CoachText } from './suggestions'

/*
 * Den flytande coachen. Eget lager: läser data, skriver aldrig träningsdata.
 * Bubblorna är regler i appen. Chatten går via coach-workern (milstolpe 2).
 */

const SHOW_AFTER_MS = 1500
const WORKOUT_QUICK = ['Upptaget – byt övning', 'Det känns för tungt', 'Hur går passet?']
const HIDE_AFTER_MS = 12000
const CHIP_ICONS = [ChatCircleDots, Barbell, TrendUp, Lightning]

const CHIP_ICON: Record<string, typeof Barbell> = {
  'Ont om tid': Timer,
  'Kör hemma': House,
  'Kör på gym': Barbell,
  'Sov dåligt': Moon,
  'Lite trött': Moon,
  'Ja, lättare': Moon,
  'Ont någonstans': FirstAid,
  'Kör som vanligt': Lightning,
  'Upptaget – byt övning': ArrowsLeftRight,
  'Det känns för tungt': Barbell,
  'Till passet': ArrowRight,
}
function checkinChips(place: 'gym' | 'hemma') {
  return ['Ont om tid', place === 'gym' ? 'Kör hemma' : 'Kör på gym', 'Sov dåligt', 'Ont någonstans', 'Kör som vanligt']
}

function pageOf({ tab, sub }: Route): CoachPage {
  if (tab === 'hem') return sub === 'kropp' ? 'kropp' : 'hem'
  return tab
}

/** V:et ur loggan i en rund platta */
function Mono({ live }: { live?: boolean }) {
  return (
    <span className={live ? 'coach-mono coach-mono--live' : 'coach-mono'} aria-hidden>
      <svg viewBox={V_VIEWBOX}>
        <path fill="currentColor" d={V_PATH} />
      </svg>
    </span>
  )
}

function CoachDock() {
  const profile = useProfile()
  const route = useRoute()
  const page = pageOf(route)
  const prefs = useCoachPrefs()
  const now = today()

  const workouts = useLive(() => db.workouts.toArray(), []) ?? []
  const sets = useLive(() => db.sets.toArray(), [])
  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const waist = useLive(() => db.waist.toArray(), []) ?? []
  const daily = useLive(() => db.daily.get(now), [now])
  const feel = useLive(() => db.kv.get(FEEL_KEY), [])?.value as Record<number, string> | undefined
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const activeId = active?.workoutId ?? null

  const [open, setOpen] = useState(false)
  const [bubble, setBubble] = useState<Nudge | null>(null)

  // Vänta tills seten laddats så att bubblan bygger på all data
  const nudge = sets ? pickNudge(page, { profile, workouts, sets, weighins, waist, daily, activeWorkoutId: activeId, feel }, now) : null
  const fresh = nudge && !prefs.seen.includes(nudge.id) ? nudge : null

  // Under passet: en enda fråga, ungefär halvvägs – så du vet att coachen finns
  const activeW = workouts.find((w) => w.id === activeId && !w.endedAt)
  const total = activeW ? SESSION_BY_ID[activeW.sessionId].slots.length : 0
  const resting = !!active?.rest && active.rest.endsAt > Date.now()
  const passHello: Nudge | null =
    activeW && active && !active.pausedAt && total > 1 && active.current === Math.floor(total / 2)
      ? { id: `pass-mitt-${activeW.id}`, text: 'Hur går det? Säg till om något är upptaget eller känns fel.', basis: '', chips: ['Bra', 'Det är tungt', 'Byt övning'], primary: false }
      : null
  const freshHello = passHello && !resting && !prefs.seen.includes(passHello.id) ? passHello : null

  // Ny sida = ny chans till en bubbla; aldrig när chatten är öppen
  useEffect(() => {
    setBubble(null)
  }, [page])
  useEffect(() => {
    const q = activeId != null ? freshHello : fresh
    if (!q || open || bubble) return
    const t = window.setTimeout(
      () => {
        setBubble(q)
        markSeen(q.id)
      },
      SHOW_AFTER_MS,
    )
    return () => window.clearTimeout(t)
  }, [fresh?.id, freshHello?.id, open, activeId, bubble])
  // Bubblan stängs av sig själv
  useEffect(() => {
    if (!bubble) return
    const t = window.setTimeout(() => setBubble(null), bubble.brief ? 6000 : HIDE_AFTER_MS)
    return () => window.clearTimeout(t)
  }, [bubble])
  // Extra luft längst ned på sidorna så avataren aldrig täcker innehåll
  useEffect(() => {
    const root = document.documentElement
    root.dataset.coach = '1'
    return () => {
      delete root.dataset.coach
    }
  }, [])

  const { week } = programPosition(profile.startDate, now)
  const ws = weekStart(now)
  const thisWeek = workouts.filter((w) => w.endedAt && w.date >= ws).length

  const tip = !!bubble && !open
  const openSheet = () => {
    setBubble(null)
    setOpen(true)
  }

  const onChip = async (label: string) => {
    const ok = aiReady(prefs) && navigator.onLine
    const r = await runChip(label, { equipment: profile.equipment, aiOk: ok })
    if (!r) {
      openSheet()
      if (ok) sendMessage(label, page)
      return
    }
    if (r.chat) {
      openSheet()
      sendMessage(r.chat, page)
      return
    }
    if (r.chips?.length) {
      // Flera steg (t.ex. var det gör ont) fortsätter i chatten
      addLocal(label, r.reply ?? '', r.chips)
      openSheet()
      return
    }
    if (r.close) return setBubble(null)
    setBubble({ id: `${bubble?.id ?? 'svar'}-ok`, text: r.reply ?? '', basis: '', brief: true })
  }

  return (
    <>
      {/* Coachen sitter i skärmens kant och pratar ut mot sidan */}
      <div className="coach-dock">
        {tip && (
          <div className="coach-tip" role="status">
            <div className="coach-tip-top">
              <button type="button" className="coach-tip-text" onClick={openSheet}>
                {bubble!.text}
              </button>
              <button
                type="button"
                className="coach-x"
                aria-label="Stäng"
                onClick={() => {
                  setBubble(null)
                }}
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            {bubble!.chips && (
              <div className="coach-tip-chips">
                {bubble!.chips.map((c, i) => (
                  <button key={c} type="button" className={i === 0 && bubble!.primary !== false ? 'coach-pill coach-pill--main' : 'coach-pill'} onClick={() => void onChip(c)}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button type="button" className="coach-tab" aria-label="Öppna coachen" aria-expanded={open} onClick={openSheet}>
          <Mono />
          {!tip && fresh && activeId == null && <span className="coach-dot" aria-hidden />}
        </button>
      </div>
      {open && (
        <CoachSheet
          page={page}
          nudge={nudge}
          doneToday={workouts.some((w) => w.endedAt && w.date === now)}
          name={profile.name}
          stats={`Vecka ${week}, ${thisWeek} av ${profile.sessionsPerWeek} pass hittills.`}
          onClose={() => {
            setOpen(false)
            if (fresh) markSeen(fresh.id)
          }}
        />
      )}
    </>
  )
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

function CoachSheet({ page, nudge, name, stats, doneToday, onClose }: { page: CoachPage; nudge: Nudge | null; name: string; stats: string; doneToday: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const closeFn = useRef(onClose)
  closeFn.current = onClose
  const prefs = useCoachPrefs()
  const ready = aiReady(prefs)
  const online = useOnline()
  const { messages, busy } = useChat()
  const [draft, setDraft] = useState('')
  const [used, setUsed] = useState<Set<string>>(new Set())
  const training = useLive(() => db.kv.get(ACTIVE_KEY).then((r) => !!r), []) ?? false
  const plan = usePlan()
  const profile = useProfile()
  // Före dagens pass: knappar som anpassar passet direkt, utan AI
  const checkin = !training && !doneToday && (page === 'hem' || page === 'pass')
  const lastMsg = messages.at(-1)
  const replies = lastMsg?.role === 'assistant' && !lastMsg.error ? (lastMsg.replies ?? parseReplies(lastMsg.text)) : []
  const chips: string[] = messages.length === 0 ? (training ? WORKOUT_QUICK : checkin ? checkinChips(plan?.place ?? 'gym') : QUICK[page]) : replies.length ? replies : training ? WORKOUT_QUICK : []

  useEffect(() => {
    // På mobil öppnas inte tangentbordet av sig självt
    ;(ready && matchMedia('(pointer: fine)').matches ? inputRef.current : closeRef.current)?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFn.current()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Följ med nedåt när svaret strömmar in
  const last = messages.at(-1)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, last?.text])

  const first = name.trim().split(/\s+/)[0]
  const send = (text: string, voice = false) => {
    if (!text.trim() || busy) return
    sendMessage(text, page, { voice })
    setDraft('')
  }
  const dictation = useDictation((t) => send(t, true))

  /** Knappar som appen sköter själv – fungerar utan AI och utan nät */
  const tap = async (label: string) => {
    if (!LOCAL_CHIPS.has(label)) return send(label)
    const done = new Set([...used, label])
    setUsed(done)
    // Det som redan är valt visas inte igen; "Till passet" först så den alltid syns
    const more = () => ['Till passet', ...checkinChips(getPlan()?.place ?? 'gym').filter((c) => !done.has(c) && c !== 'Kör hemma' && c !== 'Kör på gym' && c !== 'Kör som vanligt'), ...(done.has('Kör hemma') || done.has('Kör på gym') ? [] : [getPlan()?.place === 'hemma' ? 'Kör på gym' : 'Kör hemma'])]
    const r = await runChip(label, { equipment: profile.equipment, aiOk: ready && online })
    if (!r) return send(label)
    if (r.close) {
      window.location.hash = href('hem')
      return onClose()
    }
    if (r.chat) return send(r.chat)
    addLocal(label, r.reply ?? '', r.chips ?? (checkin ? more() : ['Till passet']))
  }
  const micOk = ready && online && canListen()
  const status = !ready ? 'LOKALA TIPS' : online ? 'ANSLUTEN' : 'OFFLINE'
  const thinking = busy && last?.role === 'assistant' && !last.text

  const empty = messages.length === 0
  const greeting = training ? 'Pass pågår' : `Hej${first ? ` ${first}` : ''}`
  const heading = training ? 'Behöver du byta eller justera något?' : checkin ? 'Något speciellt idag?' : 'Vad kan jag hjälpa dig med?'

  return (
    <div className="coach-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="coach-sheet" role="dialog" aria-modal="true" aria-label="Coach">
        <div className="coach-grab" aria-hidden />
        <header className="coach-head">
          <Mono live={dictation.listening || busy} />
          <div className="coach-head-text">
            <div className="coach-title">Coach</div>
            <div className="coach-status">
              <span className={online || !ready ? 'coach-pulse' : 'coach-pulse coach-pulse--off'} aria-hidden />
              {status} · {training ? 'PASS PÅGÅR' : PAGE_LABEL[page].toUpperCase()}
              <span className={busy ? 'coach-eq coach-eq--live' : 'coach-eq'} aria-hidden>
                <span />
                <span />
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
          {ready && canSpeak() && (
            <button
              type="button"
              className={prefs.speak ? 'coach-round coach-round--on' : 'coach-round'}
              aria-pressed={prefs.speak}
              aria-label={prefs.speak ? 'Sluta läsa upp svaren' : 'Läs upp svaren'}
              onClick={() => {
                if (prefs.speak) stopSpeaking()
                setCoachAi({ speak: !prefs.speak })
              }}
            >
              {prefs.speak ? <SpeakerHigh size={20} aria-hidden /> : <SpeakerSlash size={20} aria-hidden />}
            </button>
          )}
          <button ref={closeRef} type="button" className="coach-round" aria-label="Minimera coachen" onClick={onClose}>
            <CaretDown size={20} aria-hidden />
          </button>
        </header>

        <div className="coach-body" aria-live="polite">
          {empty && (
            <div className="coach-hero">
              <h2 className="coach-hero-title">{heading}</h2>
              <p className="coach-hero-sub">{training ? 'Fråga om övningar och byten – eller prata.' : nudge ? nudge.text : `${greeting}! ${stats}`}</p>
            </div>
          )}

          {!ready && (
            <p className="coach-off">
              AI-chatten är avstängd.{' '}
              <a className="coach-link" href={href('installningar')} onClick={onClose}>
                Slå på under Inställningar
              </a>
            </p>
          )}

          {messages.map((m, i) =>
            m.role === 'user' ? (
              <p key={m.id} className="coach-me">
                {m.text}
              </p>
            ) : m.error ? (
              <div key={m.id} className="coach-err">
                <p>{m.error}</p>
                {i === messages.length - 1 && !busy && (
                  <button type="button" className="link-btn" onClick={() => retry(m.id, page)}>
                    Försök igen
                  </button>
                )}
              </div>
            ) : m.text ? (
              <CoachText key={m.id} text={m.text} streaming={busy && i === messages.length - 1} />
            ) : null,
          )}
          {thinking && (
            <p className="coach-thinking" aria-label="Coachen tänker">
              <span />
              <span />
              <span />
            </p>
          )}
          <div ref={endRef} />
        </div>

        {!busy && !dictation.listening && chips.some((q) => LOCAL_CHIPS.has(q) || ready) && (
          <div className="coach-rows">
            {chips.map((q, i) => {
              const local = LOCAL_CHIPS.has(q)
              if (!local && !ready) return null
              const Icon = CHIP_ICON[q] ?? CHIP_ICONS[i % CHIP_ICONS.length]
              return (
                <button key={q} type="button" className="coach-row" onClick={() => void tap(q)} disabled={!local && !online}>
                  <Icon size={18} className="coach-row-icon" aria-hidden />
                  <span className="coach-row-label">{q}</span>
                  <CaretRight size={16} className="coach-row-caret" aria-hidden />
                </button>
              )
            })}
          </div>
        )}

        <form
          className="coach-form"
          onSubmit={(e) => {
            e.preventDefault()
            send(draft)
          }}
        >
          {dictation.error && (
            <p className="coach-voice-err" role="alert">
              {dictation.error}
            </p>
          )}
          <div className={dictation.listening ? 'coach-field coach-field--live' : 'coach-field'}>
            <label htmlFor="coach-input" className="sr-only">
              Fråga coachen
            </label>
            <input
              ref={inputRef}
              id="coach-input"
              className="coach-input"
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              maxLength={1000}
              value={dictation.listening ? dictation.interim : draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={dictation.listening ? 'Jag lyssnar…' : !ready ? 'Chatten är avstängd' : online ? 'Fråga coachen…' : 'Coachen behöver nät'}
              disabled={!ready}
              readOnly={dictation.listening}
            />
            {busy ? (
              <button type="button" className="coach-send" aria-label="Stoppa svaret" onClick={stop}>
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
                  <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" />
                </svg>
              </button>
            ) : dictation.listening ? (
              <button type="button" className="coach-send coach-send--live" aria-label="Sluta lyssna" onClick={dictation.stop}>
                <Microphone size={20} weight="fill" aria-hidden />
              </button>
            ) : micOk && !draft.trim() ? (
              <button type="button" className="coach-send" aria-label="Prata med coachen" onClick={dictation.start}>
                <Microphone size={20} weight="fill" aria-hidden />
              </button>
            ) : (
              <button type="submit" className="coach-send" aria-label="Skicka" disabled={!ready || !online || !draft.trim()}>
                <PaperPlaneRight size={18} weight="fill" aria-hidden />
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}

/** Ett fel i coachen får aldrig ta ner resten av appen – då försvinner bara coachen */
class CoachBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error('[LEVEL] coach', error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function Coach() {
  const { enabled } = useCoachPrefs()
  if (!enabled) return null
  return (
    <CoachBoundary>
      <CoachDock />
    </CoachBoundary>
  )
}
