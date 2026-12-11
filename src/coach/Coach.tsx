import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Barbell, CaretDown, FirstAid, House, Moon, Timer, ChatCircleDots, HandWaving, Lightning, Microphone, PaperPlaneRight, SpeakerHigh, SpeakerSlash, TrendUp, X } from '@phosphor-icons/react'
import { db } from '../db/db'
import { useLive } from '../hooks/useLive'
import { today, weekStart } from '../logic/dates'
import { programPosition } from '../logic/program'
import { ACTIVE_KEY, type ActiveState } from '../logic/active'
import { useProfile } from '../profile'
import { href, useRoute, type Route } from '../router'
import { pickNudge, PAGE_LABEL, QUICK, type CoachPage, type Nudge } from './nudges'
import { addLocal, retry, sendMessage, stop, useChat } from './chat'
import { getPlan, patchPlan, usePlan } from './plan'
import { parseReplies } from './suggestions'
import { saveMood } from '../components/home'
import { EQUIPMENT_LABEL } from '../data/types'
import { aiReady, markSeen, setCoachAi, useCoachPrefs } from './store'
import { canListen, canSpeak, stopSpeaking, useDictation } from './voice'
import { V_PATH, V_VIEWBOX } from './vmark'
import { CoachText } from './suggestions'

/*
 * Den flytande coachen. Eget lager: läser data, skriver aldrig träningsdata.
 * Bubblorna är regler i appen. Chatten går via coach-workern (milstolpe 2).
 */

const SHOW_AFTER_MS = 1500
const WORKOUT_QUICK = ['Maskinen är upptagen – vad kan jag köra i stället?', 'Det känns för tungt idag', 'Hur går passet?']
const HIDE_AFTER_MS = 12000
const CHIP_ICONS = [ChatCircleDots, Barbell, TrendUp, Lightning]

/** Knappar som appen sköter själv */
const CHECKIN: Record<string, 'kort' | 'hemma' | 'gym' | 'trott' | 'ont' | 'del' | 'vanligt' | 'stang'> = {
  'Ont om tid': 'kort',
  'Kör hemma': 'hemma',
  'Kör på gym': 'gym',
  'Sov dåligt': 'trott',
  'Ont någonstans': 'ont',
  Knä: 'del',
  Axel: 'del',
  Ländrygg: 'del',
  Höft: 'del',
  'Armbåge eller handled': 'del',
  'Kör som vanligt': 'vanligt',
  'Till passet': 'stang',
}
const CHIP_ICON: Record<string, typeof Barbell> = {
  'Ont om tid': Timer,
  'Kör hemma': House,
  'Kör på gym': Barbell,
  'Sov dåligt': Moon,
  'Ont någonstans': FirstAid,
  'Kör som vanligt': Lightning,
  'Till passet': ArrowRight,
}
const BODY: Record<string, string> = { Knä: 'knät', Axel: 'axeln', Ländrygg: 'ländryggen', Höft: 'höften', 'Armbåge eller handled': 'armbågen eller handleden' }
function checkinChips(place: 'gym' | 'hemma') {
  return ['Ont om tid', place === 'gym' ? 'Kör hemma' : 'Kör på gym', 'Sov dåligt', 'Ont någonstans', 'Kör som vanligt']
}

function pageOf({ tab, sub }: Route): CoachPage {
  if (tab === 'hem') return sub === 'kropp' ? 'kropp' : 'hem'
  return tab
}

function Orb({ size, dot, big, live }: { size: number; dot?: boolean; big?: boolean; live?: boolean }) {
  return (
    <span className={`coach-orb${big ? ' coach-orb--big' : ''}${live ? ' coach-orb--live' : ''}`} style={{ width: size, height: size }} aria-hidden>
      <span className="coach-orb-glow" />
      <span className="coach-orb-ring" />
      <span className="coach-orb-core">
        <svg viewBox={V_VIEWBOX}>
          <path fill="currentColor" d={V_PATH} />
        </svg>
      </span>
      {dot && <span className="coach-orb-dot" />}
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
  const active = useLive(() => db.kv.get(ACTIVE_KEY), [])?.value as ActiveState | undefined
  const activeId = active?.workoutId ?? null

  const [open, setOpen] = useState(false)
  const [bubble, setBubble] = useState<Nudge | null>(null)

  // Vänta tills seten laddats så att bubblan bygger på all data
  const nudge = sets ? pickNudge(page, { profile, workouts, sets, weighins, waist, daily, activeWorkoutId: activeId }, now) : null
  const fresh = nudge && !prefs.seen.includes(nudge.id) ? nudge : null

  // Ny sida = ny chans till en bubbla; aldrig under ett pass eller när chatten är öppen
  useEffect(() => setBubble(null), [page])
  useEffect(() => {
    if (!fresh || open || activeId != null || bubble) return
    const t = window.setTimeout(() => {
      setBubble(fresh)
      markSeen(fresh.id)
    }, SHOW_AFTER_MS)
    return () => window.clearTimeout(t)
  }, [fresh?.id, open, activeId, bubble])
  useEffect(() => {
    if (!bubble) return
    const t = window.setTimeout(() => setBubble(null), HIDE_AFTER_MS)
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

  return (
    <>
      <div className="coach-dock">
        {bubble && !open && (
          <div className="coach-bubble" role="status">
            <div className="coach-bubble-head">
              <span className="coach-pulse" aria-hidden />
              <span className="coach-kicker">COACH</span>
              <button type="button" className="coach-x" aria-label="Stäng tipset" onClick={() => setBubble(null)}>
                <X size={14} aria-hidden />
              </button>
            </div>
            <button type="button" className="coach-bubble-text" onClick={() => {
                setBubble(null)
                setOpen(true)
              }}>
              {bubble.text}
            </button>
          </div>
        )}
        <button type="button" className="coach-avatar" aria-label="Öppna coachen" aria-expanded={open} onClick={() => {
                setBubble(null)
                setOpen(true)
              }}>
          <Orb size={60} dot={!!fresh && !bubble && activeId == null} />
        </button>
      </div>
      {open && (
        <CoachSheet
          page={page}
          nudge={nudge}
          doneToday={workouts.some((w) => w.endedAt && w.date === now)}
          name={profile.name}
          stats={`VECKA ${week} · ${thisWeek}/${profile.sessionsPerWeek} PASS`}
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
    const a = CHECKIN[label]
    if (!a) return send(label)
    const done = new Set([...used, label])
    setUsed(done)
    // Det som redan är valt visas inte igen; "Till passet" först så den alltid syns
    const more = () => ['Till passet', ...checkinChips(getPlan()?.place ?? 'gym').filter((c) => !done.has(c) && c !== 'Kör hemma' && c !== 'Kör på gym' && c !== 'Kör som vanligt'), ...(done.has('Kör hemma') || done.has('Kör på gym') ? [] : [getPlan()?.place === 'hemma' ? 'Kör på gym' : 'Kör hemma'])]
    switch (a) {
      case 'kort':
        patchPlan({ short: true })
        return addLocal(label, 'Klart – kortpass idag. Högst två set per övning, ungefär 30 minuter. Vikterna är desamma.', more())
      case 'hemma': {
        patchPlan({ place: 'hemma', swaps: undefined })
        const eq = profile.equipment.length ? profile.equipment.map((e) => EQUIPMENT_LABEL[e].toLowerCase()).join(', ') : 'kroppsvikt'
        return addLocal(label, `Hemmapass idag med ${eq}. Appen väljer hemmavarianterna av övningarna.`, more())
      }
      case 'gym':
        patchPlan({ place: 'gym', swaps: undefined })
        return addLocal(label, 'Gympass idag. Övningarna är tillbaka till gymvarianterna.', more())
      case 'trott':
        await saveMood(today(), 'trott')
        return addLocal(label, 'Noterat. Appen håller vikterna idag – ingen ökning. Ett lugnt pass räknas lika mycket som ett tungt.', more())
      case 'ont':
        return addLocal(label, 'Var gör det ont?', ['Knä', 'Axel', 'Ländrygg', 'Höft', 'Armbåge eller handled'])
      case 'del': {
        const part = BODY[label] ?? label.toLowerCase()
        if (ready && online) return send(`Jag har ont i ${part} idag. Hur ska jag göra med dagens pass?`)
        return addLocal(label, `Hoppa över övningar som gör ont i ${part} och kör resten lugnt. Gör det fortfarande ont om några dagar, eller är det en skarp smärta – kontakta 1177.`, ['Till passet'])
      }
      case 'vanligt':
        return addLocal(label, 'Kör hårt! Passet ligger klart på startsidan.', ['Till passet'])
      case 'stang':
        window.location.hash = href('hem')
        return onClose()
    }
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
          {!empty && <Orb size={40} live={dictation.listening || busy} />}
          <div className="coach-head-text">
            {!empty && <div className="coach-title">Coach</div>}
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
              <span className="coach-hello">
                <HandWaving size={16} aria-hidden /> {greeting}
              </span>
              <Orb size={checkin ? 124 : 148} big live={dictation.listening || busy} />
              <h2 className="coach-hero-title">{heading}</h2>
              {!training && <p className="coach-hero-sub">{nudge ? nudge.text : stats}</p>}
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

        {!busy && !dictation.listening && chips.some((q) => CHECKIN[q] || ready) && (
          <div className={empty ? 'coach-chips coach-chips--center' : 'coach-chips'}>
            {chips.map((q, i) => {
              const local = !!CHECKIN[q]
              if (!local && !ready) return null
              const Icon = CHIP_ICON[q] ?? CHIP_ICONS[i % CHIP_ICONS.length]
              return (
                <button key={q} type="button" className="coach-chip" onClick={() => void tap(q)} disabled={!local && !online}>
                  <span className="coach-chip-icon" aria-hidden>
                    <Icon size={16} />
                  </span>
                  {q}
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
