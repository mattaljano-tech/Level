import { useSyncExternalStore } from 'react'
import type { CoachPage } from './nudges'
import { aiReady, getCoachPrefs } from './store'
import { buildContext } from './context'
import { speak, stopSpeaking } from './voice'

/*
 * Chatten med coachen. Historiken ligger kvar när arket minimeras.
 * (Den sparas i databasen först i milstolpe 4.)
 * Allt nätverk går via coach-workern – API-nyckeln finns aldrig i appen.
 */

export interface ChatMsg {
  id: number
  role: 'user' | 'assistant'
  text: string
  /** Svaret kom inte fram – visas med "Försök igen" */
  error?: string
  /** Frågan ställdes med rösten – svaret läses upp */
  voice?: boolean
  /** Färdiga svar som visas som knappar under meddelandet */
  replies?: string[]
}

interface ChatState {
  messages: ChatMsg[]
  busy: boolean
}

const TIMEOUT_MS = 45_000
const HISTORY = 12

let state: ChatState = { messages: [], busy: false }
let nextId = 1
const listeners = new Set<() => void>()
let controller: AbortController | null = null

function set(patch: Partial<ChatState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function patchMsg(id: number, patch: Partial<ChatMsg>) {
  set({ messages: state.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) })
}

export function useChat(): ChatState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

function errorText(status: number | null): string {
  if (status === null) return 'Coachen behöver nät. Din träning fungerar som vanligt.'
  if (status === 401) return 'Koden godtogs inte. Kontrollera den under Inställningar → Coach.'
  if (status === 429) return 'Dagens frågor är slut. Coachen är tillbaka i morgon.'
  if (status === 503) return 'AI-tjänsten är hårt belastad just nu. Försök igen om en stund.'
  if (status === 0) return 'Det tog för lång tid att få svar. Försök igen.'
  return 'Något gick fel hos coachen. Försök igen om en stund.'
}

async function run(page: CoachPage, replyId: number) {
  const prefs = getCoachPrefs()
  // Bara riktiga utbyten skickas – misslyckade svar och tomma rader hoppas över
  const history = state.messages
    .filter((m) => m.id !== replyId && !m.error && m.text.trim())
    .slice(-HISTORY)
    .map((m) => ({ role: m.role, content: m.text }))

  if (!navigator.onLine) {
    patchMsg(replyId, { error: errorText(null) })
    return
  }

  let context = ''
  try {
    context = await buildContext(page)
  } catch (e) {
    console.error('[LEVEL] coach-underlag', e)
  }

  controller = new AbortController()
  const timer = window.setTimeout(() => controller?.abort('timeout'), TIMEOUT_MS)
  try {
    const res = await fetch(`${prefs.url.trim().replace(/\/+$/, '')}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${prefs.code.trim()}` },
      body: JSON.stringify({ page, context, messages: history }),
      signal: controller.signal,
    })
    if (!res.ok || !res.body) {
      patchMsg(replyId, { error: errorText(res.status) })
      return
    }
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let text = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      text += dec.decode(value, { stream: true })
      patchMsg(replyId, { text })
    }
    if (!text.trim()) patchMsg(replyId, { error: 'Coachen svarade inte. Försök igen.' })
    else if (state.messages.find((m) => m.id === replyId)?.voice || getCoachPrefs().speak) speak(text)
  } catch (e) {
    const aborted = controller?.signal.aborted
    const reason = controller?.signal.reason
    if (aborted && reason !== 'timeout') {
      // Användaren stoppade – behåll det som hunnit komma
      const m = state.messages.find((x) => x.id === replyId)
      if (m && !m.text.trim()) set({ messages: state.messages.filter((x) => x.id !== replyId) })
    } else {
      patchMsg(replyId, { error: errorText(aborted ? 0 : navigator.onLine ? -1 : null) })
      if (!aborted) console.error('[LEVEL] coach', e)
    }
  } finally {
    window.clearTimeout(timer)
    controller = null
    set({ busy: false })
  }
}

export function sendMessage(text: string, page: CoachPage, opts: { voice?: boolean } = {}) {
  const t = text.trim()
  if (!t || state.busy || !aiReady(getCoachPrefs())) return
  const user: ChatMsg = { id: nextId++, role: 'user', text: t }
  const reply: ChatMsg = { id: nextId++, role: 'assistant', text: '', voice: opts.voice }
  set({ messages: [...state.messages, user, reply], busy: true })
  void run(page, reply.id)
}

/** Försök igen med samma fråga */
export function retry(replyId: number, page: CoachPage) {
  if (state.busy) return
  patchMsg(replyId, { error: undefined, text: '' })
  set({ busy: true })
  void run(page, replyId)
}

export function stop() {
  stopSpeaking()
  controller?.abort('user')
}

/** Ett utbyte som appen sköter själv (knappar), utan AI */
export function addLocal(userText: string, reply: string, replies: string[] = []) {
  if (state.busy) return
  const user: ChatMsg = { id: nextId++, role: 'user', text: userText }
  const bot: ChatMsg = { id: nextId++, role: 'assistant', text: reply, replies }
  set({ messages: [...state.messages, user, bot] })
}

export function clearChat() {
  stop()
  set({ messages: [], busy: false })
}
