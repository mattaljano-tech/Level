import { Nav } from './components/Nav'
import { db } from './db/db'
import { useLive } from './hooks/useLive'
import { ProfileProvider } from './profile'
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

function Screen() {
  const { tab, sub } = useRoute()
  switch (tab) {
    case 'pass':
      return sub === 'kondition' ? <Kondition /> : <Pass />
    case 'ovningar':
      return sub ? <OvningDetalj id={sub} /> : <Ovningar />
    case 'analys':
      return <Analys />
    case 'installningar':
      return sub === 'design' ? <Designsystem /> : <Installningar />
    default:
      return sub === 'kropp' ? <Kropp /> : <Hem />
  }
}

export function App() {
  const { tab } = useRoute()
  // undefined = laddar, null = ingen profil ännu
  const profile = useLive(() => db.profile.get('me').then((p) => p ?? null))

  if (profile === undefined) return <div className="status-band" aria-hidden />
  if (profile === null)
    return (
      <>
        <div className="status-band" aria-hidden />
        <Onboarding />
      </>
    )

  return (
    <ProfileProvider profile={profile}>
      <div className="status-band" aria-hidden />
      <main className="screen">
        <Screen />
      </main>
      <Nav active={tab} />
    </ProfileProvider>
  )
}
