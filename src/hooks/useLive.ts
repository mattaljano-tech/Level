import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { reportError } from '../logic/errors'

/**
 * Prenumererar på en Dexie-fråga och renderar om när datan ändras.
 * Returnerar `undefined` tills första svaret har kommit.
 * Går frågan fel startas prenumerationen om i stället för att dö tyst –
 * annars slutar skärmen uppdateras fast datan ändras.
 */
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)
  useEffect(() => {
    let sub: { unsubscribe: () => void } | null = null
    let retry: number | undefined
    let stopped = false
    const start = () => {
      sub = liveQuery(query).subscribe({
        next: (v) => setValue(v),
        error: (e) => {
          reportError(e, 'databasfråga')
          if (!stopped) retry = window.setTimeout(start, 500)
        },
      })
    }
    start()
    // När appen kommer tillbaka från bakgrunden: läs om, ifall något missats
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || stopped) return
      sub?.unsubscribe()
      start()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearTimeout(retry)
      document.removeEventListener('visibilitychange', onVisible)
      sub?.unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}
