/*
 * Spotify Web API med Authorization Code + PKCE – ingen backend.
 * Client ID och token sparas bara i den här webbläsaren (localStorage), inte i
 * databasen, så de följer inte med i exportfiler.
 */

const KEY = 'level.spotify'
const PENDING = 'level.spotify.pending'
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state'

/** Måste vara exakt samma sträng som i Spotify Developer Dashboard */
export const REDIRECT_URI = `${window.location.origin}${import.meta.env.BASE_URL}`

interface Stored {
  clientId: string
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Stored) : null
  } catch {
    return null
  }
}

function write(s: Stored | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    /* ignoreras */
  }
  window.dispatchEvent(new Event('level-spotify'))
}

export function getClientId(): string {
  return read()?.clientId ?? ''
}

export function setClientId(id: string) {
  const cur = read()
  const clean = id.trim()
  // Byts Client ID gäller inte gamla token längre
  write(clean ? { clientId: clean, ...(cur?.clientId === clean ? cur : {}) } : null)
}

export function isConnected(): boolean {
  return !!read()?.refreshToken
}

export function disconnect() {
  const cur = read()
  write(cur ? { clientId: cur.clientId } : null)
}

/* ---------- PKCE ---------- */

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

async function challengeFor(verifier: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export async function connect() {
  const clientId = getClientId()
  if (!clientId) throw new Error('Lägg in ditt Client ID först.')
  const verifier = randomString(64)
  const state = randomString(16)
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state }))
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    code_challenge_method: 'S256',
    code_challenge: await challengeFor(verifier),
    scope: SCOPES,
    state,
  })
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`)
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  })
  if (!res.ok) throw new Error(`Spotify svarade ${res.status}`)
  return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number }
}

/**
 * Körs vid appstart. Om Spotify just skickat tillbaka användaren med ?code=
 * byts koden mot token och adressen städas. Returnerar ett felmeddelande vid problem.
 */
export async function handleRedirect(): Promise<string | null> {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('code')
  const error = url.searchParams.get('error')
  const state = url.searchParams.get('state')
  if (!code && !error) return null

  const clean = () => window.history.replaceState(null, '', `${import.meta.env.BASE_URL}#/installningar`)
  let pending: { verifier: string; state: string } | null = null
  try {
    pending = JSON.parse(localStorage.getItem(PENDING) || 'null')
  } catch {
    pending = null
  }
  localStorage.removeItem(PENDING)

  if (error) {
    clean()
    return error === 'access_denied' ? 'Du avbröt kopplingen till Spotify.' : `Spotify: ${error}`
  }
  if (!pending || pending.state !== state) {
    clean()
    return 'Kopplingen kunde inte verifieras. Försök igen.'
  }
  try {
    const t = await tokenRequest({
      grant_type: 'authorization_code',
      code: code!,
      redirect_uri: REDIRECT_URI,
      client_id: getClientId(),
      code_verifier: pending.verifier,
    })
    write({ clientId: getClientId(), accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + (t.expires_in - 60) * 1000 })
    clean()
    return null
  } catch (e) {
    clean()
    return e instanceof Error ? e.message : 'Kopplingen misslyckades.'
  }
}

async function accessToken(): Promise<string | null> {
  const s = read()
  if (!s?.refreshToken) return null
  if (s.accessToken && s.expiresAt && Date.now() < s.expiresAt) return s.accessToken
  try {
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: s.clientId })
    // Svaret kan sakna ny refresh token – behåll då den gamla
    write({ ...s, accessToken: t.access_token, refreshToken: t.refresh_token ?? s.refreshToken, expiresAt: Date.now() + (t.expires_in - 60) * 1000 })
    return t.access_token
  } catch {
    return null
  }
}

async function api(path: string, init?: RequestInit): Promise<Response | null> {
  const token = await accessToken()
  if (!token) return null
  return fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}` } })
}

export interface NowPlaying {
  title: string
  artists: string
  image: string | null
  isPlaying: boolean
  url: string | null
}

export async function nowPlaying(): Promise<NowPlaying | null> {
  const res = await api('/me/player/currently-playing')
  if (!res || res.status === 204 || !res.ok) return null
  const j = await res.json()
  const item = j?.item
  if (!item) return null
  const images: { url: string; width: number }[] = item.album?.images ?? item.show?.images ?? []
  const small = [...images].sort((a, b) => a.width - b.width).find((i) => i.width >= 64) ?? images[0]
  return {
    title: item.name,
    artists: (item.artists ?? []).map((a: { name: string }) => a.name).join(', ') || item.show?.name || '',
    image: small?.url ?? null,
    isPlaying: !!j.is_playing,
    url: item.external_urls?.spotify ?? null,
  }
}

/** Nästa/föregående låt. Kräver Premium – returnerar false om Spotify nekar. */
export async function skip(direction: 'next' | 'previous'): Promise<'ok' | 'premium' | 'device' | 'error'> {
  const res = await api(`/me/player/${direction}`, { method: 'POST' })
  if (!res) return 'error'
  if (res.ok) return 'ok'
  if (res.status === 403) return 'premium'
  if (res.status === 404) return 'device'
  return 'error'
}

/** 'premium' | 'free' | null om okänt */
export async function product(): Promise<string | null> {
  const res = await api('/me')
  if (!res?.ok) return null
  const j = await res.json()
  return typeof j?.product === 'string' ? j.product : null
}
