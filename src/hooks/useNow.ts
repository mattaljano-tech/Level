import { useEffect, useState } from 'react'

/**
 * Aktuell tid som uppdateras med ett intervall. Tiden läses alltid från Date.now(),
 * så den stämmer även när iOS har pausat appen i bakgrunden.
 */
export function useNow(intervalMs = 250, active = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(Date.now())
    const id = window.setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [intervalMs, active])
  return now
}
