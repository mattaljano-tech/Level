import { Barbell, Books, ChartLineUp, GearSix, House, type Icon } from '@phosphor-icons/react'
import { href, type Tab } from '../router'

const ITEMS: { tab: Tab; label: string; icon: Icon }[] = [
  { tab: 'hem', label: 'Hem', icon: House },
  { tab: 'pass', label: 'Pass', icon: Barbell },
  { tab: 'ovningar', label: 'Övningar', icon: Books },
  { tab: 'analys', label: 'Analys', icon: ChartLineUp },
  { tab: 'installningar', label: 'Inställningar', icon: GearSix },
]

export function Nav({ active }: { active: Tab }) {
  return (
    <nav className="nav" aria-label="Huvudmeny">
      {ITEMS.map(({ tab, label, icon: IconCmp }) => {
        const current = tab === active
        return (
          <a key={tab} className="nav-item" href={href(tab)} aria-current={current ? 'page' : undefined}>
            {/* Samma vikt överallt – aktiv flik markeras med färg och accentstreck */}
            <IconCmp size={24} weight="regular" aria-hidden />
            <span>{label}</span>
          </a>
        )
      })}
    </nav>
  )
}
