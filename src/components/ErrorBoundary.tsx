import { Component, type ReactNode } from 'react'
import { db } from '../db/db'

interface State {
  error: Error | null
}

/** Rensar ett pågående pass: sparar det som loggats, tar bort tomma pass */
export async function recoverActiveWorkout() {
  try {
    await db.kv.delete('active')
    const open = (await db.workouts.toArray()).filter((w) => !w.endedAt)
    const sets = await db.sets.toArray()
    for (const w of open) {
      if (sets.some((s) => s.workoutId === w.id)) await db.workouts.update(w.id!, { endedAt: Date.now() })
      else await db.workouts.delete(w.id!)
    }
  } catch (e) {
    console.error('[LEVEL] recover', e)
  }
}

/**
 * Om något kraschar visas felet i stället för en tom skärm, med en väg ut.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('[LEVEL]', error)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="crash">
        <h1 className="page-title">Något gick fel</h1>
        <p className="muted" style={{ marginTop: 'var(--s-2)' }}>
          Ingen data är borttagen. Prova att ladda om. Hjälper inte det kan du avsluta det pågående passet – det du har loggat sparas.
        </p>
        <pre className="crash-msg">{error.message}</pre>
        <div className="stack" style={{ marginTop: 'var(--s-4)' }}>
          <button type="button" className="btn btn--primary btn--block" onClick={() => window.location.reload()}>
            Ladda om
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--block"
            onClick={async () => {
              await recoverActiveWorkout()
              window.location.hash = '#/hem'
              window.location.reload()
            }}
          >
            Avsluta pågående pass
          </button>
        </div>
      </div>
    )
  }
}
