import { createContext, useContext, type ReactNode } from 'react'
import type { Profile } from './db/db'

const ProfileContext = createContext<Profile | null>(null)

export function ProfileProvider({ profile, children }: { profile: Profile; children: ReactNode }) {
  return <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>
}

/** Profilen finns alltid efter onboarding – appens skal visas inte innan dess */
export function useProfile(): Profile {
  const p = useContext(ProfileContext)
  if (!p) throw new Error('useProfile kräver en profil')
  return p
}
