import { useCallback, useEffect, useRef, useState } from 'react'
import { EXERCISES } from '../data/exercises'

/*
 * Röst till coachen: taligenkänning in (webbläsarens egen, sv-SE) och uppläsning ut.
 * Fungerar i Chrome på Android och i Safari. Taligenkänningen behöver nät –
 * ljudet tolkas av webbläsarens leverantör (Google eller Apple), inte av LEVEL.
 * Mikrofonen är bara på medan man pratar; den lyssnar aldrig i bakgrunden.
 */

interface RecResult {
  isFinal: boolean
  0: { transcript: string }
}
interface RecEvent {
  resultIndex: number
  results: ArrayLike<RecResult>
}
interface Rec {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecCtor = new () => Rec

function recCtor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const canListen = () => typeof window !== 'undefined' && !!recCtor()
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

const ERRORS: Record<string, string> = {
  'not-allowed': 'Appen fick inte använda mikrofonen. Tillåt mikrofon för sidan i webbläsarens inställningar.',
  'service-not-allowed': 'Appen fick inte använda mikrofonen. Tillåt mikrofon för sidan i webbläsarens inställningar.',
  network: 'Taligenkänningen behöver nät.',
  'audio-capture': 'Hittade ingen mikrofon.',
}

/** Tryck och prata. Ger texten löpande och anropar onFinal när man slutat prata. */
export function useDictation(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<Rec | null>(null)
  const finalRef = useRef(onFinal)
  finalRef.current = onFinal

  const stop = useCallback(() => rec.current?.stop(), [])

  const start = useCallback(() => {
    const Ctor = recCtor()
    if (!Ctor || rec.current) return
    stopSpeaking()
    setError(null)
    setInterim('')
    const r = new Ctor()
    r.lang = 'sv-SE'
    r.continuous = false
    r.interimResults = true
    r.maxAlternatives = 1
    let text = ''
    r.onresult = (e) => {
      let fin = ''
      let mid = ''
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) fin += res[0].transcript
        else mid += res[0].transcript
      }
      text = fin
      setInterim((fin + mid).trim())
    }
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') setError(ERRORS[e.error] ?? 'Jag hörde inte riktigt. Försök igen.')
    }
    r.onend = () => {
      rec.current = null
      setListening(false)
      setInterim('')
      const t = text.trim()
      if (t) finalRef.current(t)
    }
    rec.current = r
    try {
      r.start()
      setListening(true)
    } catch {
      rec.current = null
      setError('Mikrofonen gick inte att starta. Försök igen.')
    }
  }, [])

  useEffect(() => () => rec.current?.abort(), [])

  return { listening, interim, error, start, stop, clearError: () => setError(null) }
}

/* ---------- Uppläsning ---------- */

/** Koder som [[benpress]] blir övningens namn, och tecken som låter konstigt tas bort */
export function speakable(text: string) {
  return text
    .replace(/\[\[([a-z0-9-]+)\]\]/g, (_, id: string) => EXERCISES[id]?.name ?? '')
    .replace(/[*_#>`]/g, '')
    .replace(/\s+–\s+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function swedishVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return voices.find((v) => v.lang === 'sv-SE') ?? voices.find((v) => v.lang.toLowerCase().startsWith('sv'))
}

export function speak(text: string) {
  if (!canSpeak()) return
  const t = speakable(text)
  if (!t) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(t)
  u.lang = 'sv-SE'
  const v = swedishVoice()
  if (v) u.voice = v
  u.rate = 1.05
  synth.speak(u)
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

// Vissa webbläsare laddar rösterna först efter en stund
if (canSpeak()) window.speechSynthesis.getVoices()
