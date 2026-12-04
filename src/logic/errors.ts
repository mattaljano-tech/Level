/*
 * Samlar fel som annars försvinner tyst (fel i knapptryck, databasfrågor)
 * och visar dem i en liten ruta, så att de går att rapportera och rätta.
 */

export interface AppError {
  message: string
  where: string
  at: number
}

const listeners = new Set<(e: AppError) => void>()

export function reportError(e: unknown, where = 'okänt') {
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
  console.error('[LEVEL]', where, e)
  const err = { message, where, at: Date.now() }
  listeners.forEach((l) => l(err))
}

export function onAppError(fn: (e: AppError) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let installed = false
export function installGlobalErrorHandlers() {
  if (installed) return
  installed = true
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, 'åtgärd'))
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, 'skript'))
}
