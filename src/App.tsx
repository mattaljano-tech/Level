import { Nav } from './components/Nav'
import { useRoute } from './router'
import { Analys } from './screens/Analys'
import { Designsystem } from './screens/Designsystem'
import { Hem } from './screens/Hem'
import { Installningar } from './screens/Installningar'
import { Ovningar } from './screens/Ovningar'
import { Pass } from './screens/Pass'

function Screen() {
  const { tab, sub } = useRoute()
  switch (tab) {
    case 'pass':
      return <Pass />
    case 'ovningar':
      return <Ovningar />
    case 'analys':
      return <Analys />
    case 'installningar':
      return sub === 'design' ? <Designsystem /> : <Installningar />
    default:
      return <Hem />
  }
}

export function App() {
  const { tab } = useRoute()
  return (
    <>
      <div className="status-band" aria-hidden />
      <main className="screen">
        <Screen />
      </main>
      <Nav active={tab} />
    </>
  )
}
