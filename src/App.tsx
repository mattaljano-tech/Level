import { useEffect } from 'react'
import { Intro } from './components/Intro'
import { Nav } from './components/Nav'
import { UpdateToast } from './components/UpdateToast'
import { ErrorToast } from './components/ErrorToast'
import { db } from './db/db'
import { useLive } from './hooks/useLive'
import { ProfileProvider } from './profile'
import { requestPersistence } from './logic/device'
import { configureProgram } from './logic/program'
import { useRoute } from './router'
import { Analys } from './screens/Analys'
import { Designsystem } from './screens/Designsystem'
import { Hem } from './screens/Hem'
import { Installningar } from './screens/Installningar'
import { Kondition } from './screens/Kondition'
import { Kropp } from './screens/Kropp'
import { Onboarding } from './screens/Onboarding'
import { OvningDetalj } from './screens/OvningDetalj'
import { Ovningar } from './screens/Ovningar'
import { Pass } from './screens/Pass'
import { Rorlighet } from './screens/Rorlighet'
import { Coach } from './coach/Coach'

function Screen() {
  const { tab, sub } = useRoute()
  switch (tab) {
    case 'pass':
      return sub === 'kondition' ? <Kondition /> : <Pass />
    case 'ovningar':
      return sub ? <OvningDetalj key={sub} id={sub} /> : <Ovningar />
    case 'analys':
      return <Analys />
    case 'installningar':
      return sub === 'design' ? <Designsystem /> : <Installningar />
    default:
      return sub === 'kropp' ? <Kropp /> : sub === 'rorlighet' ? <Rorlighet /> : <Hem />
  }
}

export function App() {
  const { tab } = useRoute()
  // undefined = laddar, null = ingen profil ännu
  const profile = useLive(() => db.profile.get('me').then((p) => p ?? null))

  // Självläkning: ett pågående pass som pekar på ett pass som saknas eller redan är avslutat rensas
  useEffect(() => {
    ;(async () => {
      try {
        const active = (await db.kv.get('active'))?.value as { workoutId?: number } | undefined
        if (!active) return
        const w = active.workoutId != null ? await db.workouts.get(active.workoutId) : undefined
        if (!w || w.endedAt) await db.kv.delete('active')
      } catch (e) {
        console.error('[LEVEL] självläkning', e)
      }
    })()
  }, [])

  // Be webbläsaren att inte rensa datan – all träningshistorik finns bara här
  const hasProfile = !!profile
  // Programmet (helkropp/delat, fokusval, valda steg) byggs om innan något ritas
  if (profile) configureProgram(profile)
  useEffect(() => {
    if (hasProfile) void requestPersistence()
  }, [hasProfile])

  // Öppningsanimationen ligger utanför grenarna så den inte startas om när profilen laddats
  return (
    <>
      <Intro />
      <UpdateToast />
      <ErrorToast />
      <div className="status-band" aria-hidden />
      {profile === undefined ? null : profile === null ? (
        <Onboarding />
      ) : (
        <ProfileProvider profile={profile}>
          <main className="screen">
            <Screen />
          </main>
          <Nav active={tab} />
          <Coach />
        </ProfileProvider>
      )}
    </>
  )
}
