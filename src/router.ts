import { useEffect, useState } from 'react'

/*
 * Enkel hash-routing: #/pass, #/installningar/design …
 * Hash gör att GitHub Pages aldrig behöver servera andra sökvägar än index.html,
 * och den fungerar offline i service workern utan extra regler.
 */

export const TABS = ['hem', 'pass', 'ovningar', 'analys', 'installningar'] as const
export type Tab = (typeof TABS)[number]

export interface Route {
  tab: Tab
  sub: string | null
}

function parse(hash: string): Route {
  const [first, ...rest] = hash.replace(/^#\/?/, '').split('/')
  const tab = (TABS as readonly string[]).includes(first) ? (first as Tab) : 'hem'
  return { tab, sub: rest.length ? rest.join('/') : null }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))

  useEffect(() => {
    const onChange = () => {
      setRoute(parse(window.location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  return route
}

export function href(tab: Tab, sub?: string) {
  return sub ? `#/${tab}/${sub}` : `#/${tab}`
}
