import { backupFileName, exportAll } from '../db/backup'

/* ---------- Skyddad lagring ---------- */

/**
 * Ber webbläsaren att inte rensa appens data när det blir ont om plats.
 * Installerade appar får det ofta automatiskt. Anropas när det finns en profil.
 */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

/* ---------- Säkerhetskopia ---------- */

const BACKUP_KEY = 'level.lastBackupAt'
const SNOOZE_KEY = 'level.backupSnoozedAt'
const DAY = 86_400_000
const INTERVAL = 30 * DAY

function readNum(key: string) {
  try {
    const n = Number(localStorage.getItem(key))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

function writeNum(key: string, n: number) {
  try {
    localStorage.setItem(key, String(n))
  } catch {
    /* ignoreras */
  }
}

/** Laddar ned all data som en fil och kommer ihåg när det gjordes */
export async function downloadBackup() {
  const blob = await exportAll()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName()
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  writeNum(BACKUP_KEY, Date.now())
}

/** Dags att påminna? En gång i månaden, räknat från start eller senaste kopian. "Inte nu" skjuter upp en vecka. */
export function backupDue(startedAt: number, now = Date.now()) {
  const last = readNum(BACKUP_KEY) ?? startedAt
  const snoozed = readNum(SNOOZE_KEY)
  if (snoozed && now - snoozed < 7 * DAY) return false
  return now - last >= INTERVAL
}

export function snoozeBackup() {
  writeNum(SNOOZE_KEY, Date.now())
}

/* ---------- Installation på hemskärmen ---------- */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

/** Chrome/Android: spara installationsfrågan så att vi kan visa den när användaren trycker */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as InstallPromptEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    listeners.forEach((l) => l())
  })
}

export function onInstallChange(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function canPromptInstall() {
  return deferredPrompt != null
}

export async function promptInstall() {
  const p = deferredPrompt
  if (!p) return false
  deferredPrompt = null
  await p.prompt()
  const { outcome } = await p.userChoice
  listeners.forEach((l) => l())
  return outcome === 'accepted'
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}

export function isIos() {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

const INSTALL_DISMISSED = 'level.installHintDismissed'

export function installHintDismissed() {
  try {
    return !!localStorage.getItem(INSTALL_DISMISSED)
  } catch {
    return true
  }
}

export function dismissInstallHint() {
  try {
    localStorage.setItem(INSTALL_DISMISSED, '1')
  } catch {
    /* ignoreras */
  }
}
