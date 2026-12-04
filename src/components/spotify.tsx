import { useCallback, useEffect, useState } from 'react'
import { SkipBack, SkipForward, SpotifyLogo } from '@phosphor-icons/react'
import { useNow } from '../hooks/useNow'
import { REDIRECT_URI, connect, disconnect, getClientId, isConnected, nowPlaying, product, setClientId, skip, type NowPlaying } from '../logic/spotify'
import { TextInput } from './form'

/** Följer kopplingsstatus även när den ändras i en annan del av appen */
export function useSpotifyConnected() {
  const [connected, setConnected] = useState(isConnected)
  useEffect(() => {
    const on = () => setConnected(isConnected())
    window.addEventListener('level-spotify', on)
    window.addEventListener('storage', on)
    return () => {
      window.removeEventListener('level-spotify', on)
      window.removeEventListener('storage', on)
    }
  }, [])
  return connected
}

/** Liten, diskret spelare på startsidan. Döljs helt om Spotify inte är kopplat. */
export function SpotifyMini() {
  const connected = useSpotifyConnected()
  const [track, setTrack] = useState<NowPlaying | null>(null)
  const [canControl, setCanControl] = useState(true)
  const [msg, setMsg] = useState<string | null>(null)
  const tick = useNow(5000, connected)

  const refresh = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    setTrack(await nowPlaying())
  }, [])

  useEffect(() => {
    if (connected) refresh()
  }, [connected, tick, refresh])

  useEffect(() => {
    if (!connected) return
    product().then((p) => setCanControl(p !== 'free'))
  }, [connected])

  if (!connected) return null

  const doSkip = async (dir: 'next' | 'previous') => {
    const r = await skip(dir)
    if (r === 'premium') {
      setCanControl(false)
      setMsg('Byta låt kräver Spotify Premium.')
    } else if (r === 'device') setMsg('Ingen aktiv Spotify-enhet.')
    else setMsg(null)
    window.setTimeout(refresh, 600)
  }

  return (
    <div className="spotify" aria-label="Spelas nu på Spotify">
      {track?.image ? <img className="spotify-art" src={track.image} alt="" width={44} height={44} /> : <span className="spotify-art spotify-art--empty"><SpotifyLogo size={22} aria-hidden /></span>}
      <div className="spotify-text">
        {track ? (
          <>
            <span className="spotify-title">{track.title}</span>
            <span className="spotify-artist">
              {track.artists}
              {!track.isPlaying && ' · pausad'}
            </span>
          </>
        ) : (
          <span className="spotify-artist">Inget spelas just nu</span>
        )}
        {msg && <span className="spotify-artist">{msg}</span>}
      </div>
      {track && canControl && (
        <div className="spotify-ctrl">
          <button type="button" aria-label="Föregående låt" onClick={() => doSkip('previous')}>
            <SkipBack size={22} aria-hidden />
          </button>
          <button type="button" aria-label="Nästa låt" onClick={() => doSkip('next')}>
            <SkipForward size={22} aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

/** Spotify under Inställningar: Client ID, redirect-URI och koppla/koppla från */
export function SpotifySettings() {
  const connected = useSpotifyConnected()
  const [clientId, setId] = useState(getClientId)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(() => {
    const m = sessionStorage.getItem('level.spotify.msg')
    sessionStorage.removeItem('level.spotify.msg')
    return m
  })

  return (
    <div>
      <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>
        Visar låten som spelas på startsidan, med knappar för föregående och nästa låt. Kräver en egen app i Spotify Developer Dashboard (se README) och att du har Spotify Premium.
      </p>
      <TextInput
        label="Client ID"
        value={clientId}
        onChange={(v) => {
          setId(v)
          setClientId(v)
        }}
        hint={connected ? 'Kopplat.' : undefined}
      />
      <div className="field">
        <span className="field-label">Redirect URI – klistra in exakt så här i Spotify</span>
        <div className="weighin" style={{ marginTop: 0 }}>
          <code className="redirect-uri">{REDIRECT_URI}</code>
          <button
            type="button"
            className="btn btn--secondary deck-done-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(REDIRECT_URI)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            {copied ? 'Kopierad' : 'Kopiera'}
          </button>
        </div>
      </div>
      <div className="stack" style={{ marginTop: 'var(--s-4)' }}>
        {connected ? (
          <button type="button" className="btn btn--secondary btn--block" onClick={disconnect}>
            Koppla från Spotify
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary btn--block"
            disabled={!clientId.trim()}
            onClick={() => connect().catch((e) => setError(e instanceof Error ? e.message : 'Något gick fel.'))}
          >
            Koppla Spotify
          </button>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
