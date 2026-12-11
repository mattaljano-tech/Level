import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/*
 * UI-inställningar (tema och menyplacering).
 * Sparas i localStorage så att index.html kan läsa dem före första rendering
 * och undvika att skärmen blinkar. Övrig data hamnar i IndexedDB (milstolpe 2).
 */

export type ThemePref = 'dark' | 'light' | 'system'
export type NavPlacement = 'bottom' | 'side'

export interface UiSettings {
  theme: ThemePref
  nav: NavPlacement
  /** Pip när vilan är slut och vid intervallbyten – iPhone kan inte vibrera från webbappar */
  restSound: boolean
}

const KEY = 'level.ui'
const DEFAULTS: UiSettings = { theme: 'dark', nav: 'bottom', restSound: true }

function load(): UiSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<UiSettings>
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'system' ? parsed.theme : 'dark',
      nav: parsed.nav === 'side' ? 'side' : 'bottom',
      restSound: parsed.restSound !== false,
    }
  } catch {
    return DEFAULTS
  }
}

function save(s: UiSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* privat läge eller full lagring – inställningen gäller ändå under sessionen */
  }
}

interface Ctx extends UiSettings {
  resolvedTheme: 'dark' | 'light'
  update: (patch: Partial<UiSettings>) => void
}

const SettingsContext = createContext<Ctx | null>(null)

const lightQuery = () => window.matchMedia('(prefers-color-scheme: light)')

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(load)
  const [systemLight, setSystemLight] = useState(() => lightQuery().matches)

  useEffect(() => {
    const mq = lightQuery()
    const onChange = () => setSystemLight(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme: 'dark' | 'light' =
    settings.theme === 'system' ? (systemLight ? 'light' : 'dark') : settings.theme

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolvedTheme
    root.dataset.nav = settings.nav
    // Android/Chrome färgar statusfältet efter theme-color
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta && bg) meta.content = bg
  }, [resolvedTheme, settings.nav])

  const update = useCallback((patch: Partial<UiSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      save(next)
      return next
    })
  }, [])

  const value = useMemo(() => ({ ...settings, resolvedTheme, update }), [settings, resolvedTheme, update])

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings måste användas inom SettingsProvider')
  return ctx
}
