/*
 * Programmet i kortform – används för visning i milstolpe 1.
 * Byggs ut med id, hemmavarianter, alternativ och progression i milstolpe 2.
 */

export type Muscle = 'Ben' | 'Säte' | 'Baksida lår' | 'Bröst' | 'Rygg' | 'Axlar' | 'Armar' | 'Bål'

export interface ProgramExercise {
  name: string
  sets: number
  reps: string
  muscle: Muscle
}

export interface ProgramSession {
  id: 'A' | 'B' | 'C' | 'D'
  title: string
  exercises: ProgramExercise[]
}

export const PROGRAM: ProgramSession[] = [
  {
    id: 'A',
    title: 'Underkropp',
    exercises: [
      { name: 'Knäböj', sets: 4, reps: '6–8', muscle: 'Ben' },
      { name: 'Rumänsk marklyft', sets: 3, reps: '8–10', muscle: 'Baksida lår' },
      { name: 'Bulgariska utfall', sets: 3, reps: '8–12/ben', muscle: 'Ben' },
      { name: 'Lårcurl', sets: 3, reps: '10–15', muscle: 'Baksida lår' },
      { name: 'Pallof press', sets: 3, reps: '10/sida', muscle: 'Bål' },
    ],
  },
  {
    id: 'B',
    title: 'Överkropp',
    exercises: [
      { name: 'Bänkpress', sets: 4, reps: '6–8', muscle: 'Bröst' },
      { name: 'Skivstångsrodd', sets: 4, reps: '8–10', muscle: 'Rygg' },
      { name: 'Hantelpress axlar', sets: 3, reps: '8–12', muscle: 'Axlar' },
      { name: 'Latsdrag eller chins', sets: 3, reps: '8–12', muscle: 'Rygg' },
      { name: 'Facepulls', sets: 3, reps: '12–15', muscle: 'Axlar' },
    ],
  },
  {
    id: 'C',
    title: 'Underkropp',
    exercises: [
      { name: 'Marklyft', sets: 3, reps: '5–6', muscle: 'Baksida lår' },
      { name: 'Hip thrust', sets: 4, reps: '8–12', muscle: 'Säte' },
      { name: 'Benpress eller frontböj', sets: 3, reps: '10–12', muscle: 'Ben' },
      { name: 'Gående utfall', sets: 2, reps: '12/ben', muscle: 'Ben' },
      { name: 'Dead bug', sets: 3, reps: '8/sida', muscle: 'Bål' },
    ],
  },
  {
    id: 'D',
    title: 'Överkropp',
    exercises: [
      { name: 'Chins', sets: 4, reps: '6–10', muscle: 'Rygg' },
      { name: 'Lutande hantelpress', sets: 3, reps: '8–12', muscle: 'Bröst' },
      { name: 'Sittande kabelrodd', sets: 3, reps: '10–12', muscle: 'Rygg' },
      { name: 'Dips eller armhävningar', sets: 3, reps: '8–12', muscle: 'Bröst' },
      { name: 'Sidolyft', sets: 3, reps: '12–15', muscle: 'Axlar' },
    ],
  },
]
