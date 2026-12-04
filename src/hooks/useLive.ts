import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'

/**
 * Prenumererar på en Dexie-fråga och renderar om när datan ändras.
 * Returnerar `undefined` tills första svaret har kommit.
 */
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined)
  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (v) => setValue(v),
      error: (e) => console.error('[LEVEL] liveQuery', e),
    })
    return () => sub.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}
