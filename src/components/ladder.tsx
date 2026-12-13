import { EXERCISES } from '../data/exercises'
import type { Exercise } from '../data/types'
import { db } from '../db/db'
import { nextVariants } from '../logic/program'
import { useProfile } from '../profile'

/**
 * Byter steg i progressionsstegen (till exempel lutande armhävningar → armhävningar).
 * Valet sparas i profilen och gäller tills du byter igen.
 */
export function LadderButton({ from, to, label }: { from: Exercise; to: string; label: (name: string) => string }) {
  const profile = useProfile()
  const target = EXERCISES[to]
  if (!target) return null
  return (
    <button
      type="button"
      className="link-btn"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => void db.profile.update('me', { variants: nextVariants(profile.variants, from.id, to) })}
    >
      {label(target.name)}
    </button>
  )
}
