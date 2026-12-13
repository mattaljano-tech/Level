import { useState } from 'react'
import { EXERCISE_LIST } from '../data/exercises'
import type { Equipment, Exercise, MuscleGroup, Place } from '../data/types'
import { canDoAtHome, usageOf } from './program'

/**
 * Det man har valt i Övningar-fliken (Gym/Hemma, muskelgrupp, var i listan man var).
 * Ligger kvar när man öppnar en övning och går tillbaka – och när man byter flik.
 * Sparas i sessionStorage så att det också överlever en omladdning under samma besök.
 */
export interface BrowseState {
  place: Place
  filter: MuscleGroup | 'Alla'
  scrollY: number
}

const KEY = 'level.ovningar'

function load(): BrowseState {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (raw) return { place: 'gym', filter: 'Alla', scrollY: 0, ...JSON.parse(raw) }
  } catch {
    /* privat läge m.m. – standardvärden räcker */
  }
  return { place: 'gym', filter: 'Alla', scrollY: 0 }
}

let state: BrowseState = load()

export function getBrowse(): BrowseState {
  return state
}

export function setBrowse(patch: Partial<BrowseState>) {
  state = { ...state, ...patch }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* ignoreras */
  }
}

/** useState som också skriver till det delade läget */
export function useBrowse<K extends 'place' | 'filter'>(key: K): [BrowseState[K], (v: BrowseState[K]) => void] {
  const [value, setValue] = useState<BrowseState[K]>(() => state[key])
  return [
    value,
    (v) => {
      setBrowse({ [key]: v, scrollY: 0 } as Partial<BrowseState>)
      setValue(v)
    },
  ]
}

/** Listan som visas i fliken – samma ordning används när man sveper mellan övningar */
export function browseList(filter: MuscleGroup | 'Alla', place: Place, equipment: Equipment[]): Exercise[] {
  return EXERCISE_LIST.filter((ex) => {
    if (filter !== 'Alla' && ex.group !== filter) return false
    const uses = usageOf(ex.id)
    // Gym: övningar i programmet, gymövningar och sådant som inte hör till en plats (rörlighet, steg i stegarna)
    if (place === 'gym') return uses.some((u) => u.role !== 'hemma') || ex.home === null || uses.length === 0
    return canDoAtHome(ex, equipment)
  }).sort((a, b) => a.name.localeCompare(b.name, 'sv'))
}
