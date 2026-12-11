import { useEffect, useState } from 'react'
import {
  backupDue,
  canPromptInstall,
  dismissInstallHint,
  downloadBackup,
  installHintDismissed,
  isIos,
  isStandalone,
  onInstallChange,
  promptInstall,
  snoozeBackup,
} from '../logic/device'
import type { WeekSummary } from '../logic/highlights'
import { formatNumber } from './ui'

/**
 * En lugn rad på startsidan – högst en åt gången:
 * 1. Installera på hemskärmen (när appen är öppen i webbläsaren)
 * 2. Säkerhetskopia en gång i månaden
 * Allt data finns bara i telefonen, så båda skyddar användarens historik.
 */
export function HomeNotice({ startedAt }: { startedAt: number }) {
  const [, force] = useState(0)
  const [hidden, setHidden] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => onInstallChange(() => force((n) => n + 1)), [])

  if (hidden) return null

  if (!isStandalone() && !installHintDismissed()) {
    const close = () => {
      dismissInstallHint()
      setHidden(true)
    }
    const ios = isIos()
    const native = canPromptInstall()
    return (
      <aside className="home-notice" aria-label="Installera appen">
        <p className="home-notice-title">Lägg LEVEL på hemskärmen</p>
        <p className="home-notice-text">
          {native ? (
            <>Då öppnas den som en vanlig app, utan webbläsarens fält – och din träningsdata ligger säkrare.</>
          ) : ios ? (
            <>
              Tryck på <strong>Dela</strong> (rutan med en pil uppåt) i Safari och välj <strong>Lägg till på hemskärmen</strong>. Då öppnas LEVEL som en app, och Safari rensar inte din
              träningsdata.
            </>
          ) : (
            <>
              Öppna webbläsarens meny (⋮) och välj <strong>Installera app</strong> eller <strong>Lägg till på startskärmen</strong>. Då öppnas LEVEL som en app, och datan ligger säkrare.
            </>
          )}
        </p>
        <div className="home-notice-actions">
          {native && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={async () => {
                if (await promptInstall()) close()
              }}
            >
              Installera
            </button>
          )}
          <button type="button" className="link-btn" onClick={close}>
            {native ? 'Inte nu' : 'Uppfattat'}
          </button>
        </div>
      </aside>
    )
  }

  if (saved) {
    return (
      <aside className="home-notice" aria-live="polite">
        <p className="home-notice-text">Klart – kopian ligger bland dina nedladdade filer. Nästa påminnelse om en månad.</p>
      </aside>
    )
  }

  if (backupDue(startedAt)) {
    return (
      <aside className="home-notice" aria-label="Säkerhetskopia">
        <p className="home-notice-title">Dags för en säkerhetskopia</p>
        <p className="home-notice-text">All träning finns bara i den här telefonen. En kopia i månaden gör att inget går förlorat om telefonen byts ut eller tappas.</p>
        <div className="home-notice-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={async () => {
              await downloadBackup()
              setSaved(true)
            }}
          >
            Spara kopia
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              snoozeBackup()
              setHidden(true)
            }}
          >
            Inte nu
          </button>
        </div>
      </aside>
    )
  }

  return null
}

/* ---------- Förra veckan ---------- */

const SEEN_KEY = 'level.weekSummarySeen'

/** Förra veckan i en mening, måndag–onsdag. Försvinner när man trycker Okej. */
export function WeekSummaryLine({ summary }: { summary: WeekSummary | null }) {
  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(SEEN_KEY)
    } catch {
      return null
    }
  })
  if (!summary || seen === summary.weekStart) return null

  const parts: string[] = []
  if (summary.sessions > 0) parts.push(summary.sessions === 1 ? '1 pass' : `${summary.sessions} pass`)
  if (summary.weightDelta != null) {
    const d = summary.weightDelta
    parts.push(d === 0 ? 'snittvikten oförändrad' : `snittvikten ${d < 0 ? '−' : '+'}${formatNumber(Math.abs(d), 1)} kg`)
  }
  if (summary.lift) parts.push(`${summary.lift.name.toLowerCase()} +${formatNumber(summary.lift.kg, summary.lift.kg % 1 ? 1 : 0)} kg`)

  return (
    <aside className="home-notice week-summary" aria-label="Förra veckan">
      <p className="home-notice-title">Förra veckan</p>
      <p className="week-summary-text num">{parts.join(' · ')}</p>
      <div className="home-notice-actions">
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            try {
              localStorage.setItem(SEEN_KEY, summary.weekStart)
            } catch {
              /* ignoreras */
            }
            setSeen(summary.weekStart)
          }}
        >
          Okej
        </button>
      </div>
    </aside>
  )
}
