import Dexie, { type EntityTable } from 'dexie'
import type { Equipment, Focus, Place, SessionId, SessionsPerWeek, Sex } from '../data/types'

/* ---------- Typer ---------- */

export interface Dumbbells {
  min: number
  max: number
  step: number
}

export interface Profile {
  id: 'me'
  name: string
  sex: Sex
  age: number
  heightCm: number
  startWeightKg: number
  goalWeightKg: number
  /** Veckomål – hur många pass användaren tror sig hinna. Programmet roterar oavsett. */
  sessionsPerWeek: SessionsPerWeek
  equipment: Equipment[]
  dumbbells: Dumbbells | null
  kettlebellKg: number | null
  /** Startvikt per övnings-id. null = "jag testar mig fram första passet". */
  startWeights: Record<string, number> | null
  /** Progressionssteg i kg */
  stepUpperKg: number
  stepLowerKg: number
  /** Vilotider i sekunder */
  restBaseSec: number
  restIsoSec: number
  /** Vad användaren vill prioritera. Saknas = helhet. */
  focus?: Focus
  /** Valda varianter i progressionsstegarna: övnings-id → variant som används i stället */
  variants?: Record<string, string>
  /** Programstart, YYYY-MM-DD */
  startDate: string
  createdAt: number
}

export interface Workout {
  id?: number
  date: string
  sessionId: SessionId
  place: Place
  startedAt: number
  endedAt: number | null
  deload: boolean
  sleep: number | null
  energy: number | null
  /** Pausad tid i ms, räknas inte in i passets längd */
  pausedMs?: number
  /** Kortpass: högst två set per övning, ingen avslutning */
  short?: boolean
  /** Vikterna hålls – förra passet kändes tungt */
  hold?: boolean
}

export interface SetLog {
  id?: number
  workoutId: number
  exerciseId: string
  slotIndex: number
  setIndex: number
  date: string
  kg: number
  reps: number
  rir: number | null
  warmup: boolean
  doneAt: number
}

export interface WeighIn {
  date: string
  kg: number
}

export interface Waist {
  date: string
  cm: number
}

export interface Cardio {
  id?: number
  date: string
  type: string
  minutes: number
  rpe: number
}

export interface Daily {
  date: string
  sleep?: number
  energy?: number
  protein?: boolean
}

export interface Photo {
  id?: number
  date: string
  blob: Blob
}

export interface KV {
  key: string
  value: unknown
}

/* ---------- Databas ---------- */

export const db = new Dexie('level') as Dexie & {
  profile: EntityTable<Profile, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sets: EntityTable<SetLog, 'id'>
  weighins: EntityTable<WeighIn, 'date'>
  waist: EntityTable<Waist, 'date'>
  cardio: EntityTable<Cardio, 'id'>
  daily: EntityTable<Daily, 'date'>
  photos: EntityTable<Photo, 'id'>
  kv: EntityTable<KV, 'key'>
}

db.version(1).stores({
  profile: 'id',
  workouts: '++id, date, sessionId, endedAt',
  sets: '++id, workoutId, exerciseId, date',
  weighins: 'date',
  waist: 'date',
  cardio: '++id, date',
  daily: 'date',
  photos: '++id, date',
  kv: 'key',
})

export const TABLES = ['profile', 'workouts', 'sets', 'weighins', 'waist', 'cardio', 'daily', 'photos', 'kv'] as const
export type TableName = (typeof TABLES)[number]
