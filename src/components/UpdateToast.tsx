import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Ny version av appen: visas som en liten rad längst ned. Uppdatering sker först
 * när användaren trycker – så att appen aldrig laddas om mitt i ett pass.
 */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Leta efter ny version när appen öppnas och varje timme
      if (reg) window.setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })
  const [hideOffline, setHideOffline] = useState(false)

  useEffect(() => {
    if (!offlineReady) return
    const t = window.setTimeout(() => {
      setHideOffline(true)
      setOfflineReady(false)
    }, 4000)
    return () => window.clearTimeout(t)
  }, [offlineReady, setOfflineReady])

  if (needRefresh) {
    return (
      <div className="toast" role="status">
        <span>En ny version av LEVEL finns.</span>
        <div className="toast-actions">
          <button type="button" className="link-btn" onClick={() => setNeedRefresh(false)}>
            Senare
          </button>
          <button type="button" className="btn btn--primary deck-done-btn" onClick={() => updateServiceWorker(true)}>
            Uppdatera
          </button>
        </div>
      </div>
    )
  }
  if (offlineReady && !hideOffline) {
    return (
      <div className="toast" role="status">
        <span>Klart – LEVEL fungerar nu även utan nät.</span>
      </div>
    )
  }
  return null
}
