/** Hemmautrustning som användaren kan bocka i. "Inget" = tom lista. */
export type Equipment = 'hantlar' | 'kettlebell' | 'gummiband' | 'chinsstang' | 'bank'

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  hantlar: 'Hantlar',
  kettlebell: 'Kettlebell',
  gummiband: 'Gummiband',
  chinsstang: 'Chinsstång',
  bank: 'Bänk',
}

/** Muskelgrupp för filter i biblioteket */
export type MuscleGroup = 'Ben' | 'Säte' | 'Baksida lår' | 'Bröst' | 'Rygg' | 'Axlar' | 'Armar' | 'Bål' | 'Kondition' | 'Rörlighet'

export const MUSCLE_GROUPS: MuscleGroup[] = ['Ben', 'Säte', 'Baksida lår', 'Bröst', 'Rygg', 'Axlar', 'Armar', 'Bål', 'Kondition', 'Rörlighet']

/** Hur övningen belastas – styr viktsteg och om startvikt efterfrågas */
export type Load = 'skivstang' | 'hantlar' | 'kettlebell' | 'maskin' | 'kabel' | 'band' | 'kroppsvikt' | 'kondition'

/** Basövningar får längre vila och större viktsteg än isolering */
export type Kind = 'bas' | 'isolering' | 'kondition' | 'rorlighet'

/** Över- eller underkropp – styr progressionssteget (+2,5 / +5 kg) */
export type Region = 'over' | 'under' | 'bal'

export interface Exercise {
  id: string
  name: string
  group: MuscleGroup
  primary: string[]
  secondary: string[]
  kind: Kind
  region: Region
  load: Load
  /**
   * Utrustning som krävs för att göra övningen hemma.
   * null = kräver gym. [] = går att göra hemma utan utrustning.
   */
  home: Equipment[] | null
  setup: string
  steps: string[]
  faults: string[]
  breathing: string
  /** Nästa svårare variant i progressionsstegen (kroppsvikt) */
  harder?: string
  /** Lättare variant i samma stege */
  easier?: string
}

export type RepUnit = 'reps' | 'reps/ben' | 'reps/sida'

export interface Slot {
  /** Övningen på gymmet */
  exercise: string
  sets: number
  repMin: number
  repMax: number
  unit: RepUnit
  /** Likvärdiga byten på gymmet ("maskinen upptagen") */
  swaps: string[]
  /** Hemmavarianter i prioritetsordning. Den sista kräver ingen utrustning. */
  home: string[]
  /** Fokusövning: hoppas över i kortpass, och hemma om ingen variant går att göra */
  optional?: boolean
}

/** A–D = delat upplägg (3–5 pass/vecka), H1–H2 = helkropp (2 pass/vecka) */
export type SessionId = 'A' | 'B' | 'C' | 'D' | 'H1' | 'H2'

export interface ProgramSession {
  id: SessionId
  title: string
  focus: string
  slots: Slot[]
}

export type Sex = 'kvinna' | 'man'
export type Place = 'gym' | 'hemma'

export type SessionsPerWeek = 2 | 3 | 4 | 5
export const SESSIONS_OPTIONS: SessionsPerWeek[] = [2, 3, 4, 5]

/** Vad användaren vill prioritera. Lägger till en fokusövning i två av passen. */
export type Focus = 'helhet' | 'armar' | 'brost' | 'axlar' | 'rumpa' | 'rygg'

export const FOCUS_OPTIONS: { id: Focus; label: string; sub: string }[] = [
  { id: 'helhet', label: 'Helhet', sub: 'Programmet som det är' },
  { id: 'armar', label: 'Armar', sub: 'Biceps och triceps i två pass' },
  { id: 'brost', label: 'Bröst', sub: 'Mer press i två pass' },
  { id: 'axlar', label: 'Axlar', sub: 'Sidolyft och bakre axel' },
  { id: 'rumpa', label: 'Rumpa och ben', sub: 'Hip thrust och höftabduktion' },
  { id: 'rygg', label: 'Rygg och hållning', sub: 'Mer rodd och facepulls' },
]
