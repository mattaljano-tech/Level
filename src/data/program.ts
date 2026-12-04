import type { ProgramSession } from './types'

/*
 * Överkropp/underkropp, fyra pass. Vid 3 pass/vecka roteras A→B→C→D löpande.
 * home: hemmavarianter i prioritetsordning – den första vars utrustning finns väljs.
 */
export const PROGRAM: ProgramSession[] = [
  {
    id: 'A',
    title: 'Underkropp',
    focus: 'Knäböjfokus',
    slots: [
      { exercise: 'knaboj', sets: 4, repMin: 6, repMax: 8, unit: 'reps', swaps: ['frontboj', 'benpress'], home: ['gobletknaboj', 'gobletknaboj-kb', 'tempoknaboj'] },
      { exercise: 'rumansk-marklyft', sets: 3, repMin: 8, repMax: 10, unit: 'reps', swaps: ['rumansk-marklyft-hantlar'], home: ['rumansk-marklyft-hantlar', 'kb-marklyft', 'enbens-marklyft'] },
      { exercise: 'bulgariska-utfall', sets: 3, repMin: 8, repMax: 12, unit: 'reps/ben', swaps: ['gaende-utfall', 'step-up'], home: ['bulgariska-utfall'] },
      { exercise: 'larcurl', sets: 3, repMin: 10, repMax: 15, unit: 'reps', swaps: ['glidande-larcurl'], home: ['larcurl-band', 'glidande-larcurl'] },
      { exercise: 'pallof-press', sets: 3, repMin: 10, repMax: 10, unit: 'reps/sida', swaps: ['pallof-band', 'sidoplanka'], home: ['pallof-band', 'sidoplanka'] },
    ],
  },
  {
    id: 'B',
    title: 'Överkropp',
    focus: 'Press',
    slots: [
      { exercise: 'bankpress', sets: 4, repMin: 6, repMax: 8, unit: 'reps', swaps: ['hantelpress'], home: ['hantelpress', 'hantelpress-golv', 'armhavningar'] },
      { exercise: 'skivstangsrodd', sets: 4, repMin: 8, repMax: 10, unit: 'reps', swaps: ['hantelrodd', 'kabelrodd'], home: ['hantelrodd', 'bandrodd', 'superman-rodd'] },
      { exercise: 'hantelpress-axlar', sets: 3, repMin: 8, repMax: 12, unit: 'reps', swaps: [], home: ['hantelpress-axlar', 'axelpress-band', 'pike-armhavningar'] },
      { exercise: 'latsdrag', sets: 3, repMin: 8, repMax: 12, unit: 'reps', swaps: ['chins', 'kabelrodd'], home: ['chins', 'latsdrag-band', 'hantelrodd', 'superman-rodd'] },
      { exercise: 'facepulls', sets: 3, repMin: 12, repMax: 15, unit: 'reps', swaps: ['omvanda-flyes'], home: ['facepulls-band', 'omvanda-flyes', 'ytw'] },
    ],
  },
  {
    id: 'C',
    title: 'Underkropp',
    focus: 'Höftfokus',
    slots: [
      { exercise: 'marklyft', sets: 3, repMin: 5, repMax: 6, unit: 'reps', swaps: ['rumansk-marklyft'], home: ['marklyft-hantlar', 'kb-marklyft', 'enbens-marklyft'] },
      { exercise: 'hip-thrust', sets: 4, repMin: 8, repMax: 12, unit: 'reps', swaps: ['hip-thrust-hemma'], home: ['hip-thrust-hemma'] },
      { exercise: 'benpress', sets: 3, repMin: 10, repMax: 12, unit: 'reps', swaps: ['frontboj', 'gobletknaboj'], home: ['gobletknaboj', 'gobletknaboj-kb', 'step-up'] },
      { exercise: 'gaende-utfall', sets: 2, repMin: 12, repMax: 12, unit: 'reps/ben', swaps: ['bulgariska-utfall', 'step-up'], home: ['gaende-utfall'] },
      { exercise: 'dead-bug', sets: 3, repMin: 8, repMax: 8, unit: 'reps/sida', swaps: ['sidoplanka'], home: ['dead-bug'] },
    ],
  },
  {
    id: 'D',
    title: 'Överkropp',
    focus: 'Drag',
    slots: [
      { exercise: 'chins', sets: 4, repMin: 6, repMax: 10, unit: 'reps', swaps: ['latsdrag'], home: ['chins', 'latsdrag-band', 'hantelrodd', 'superman-rodd'] },
      { exercise: 'lutande-hantelpress', sets: 3, repMin: 8, repMax: 12, unit: 'reps', swaps: ['hantelpress', 'bankpress'], home: ['lutande-hantelpress', 'hantelpress-golv', 'armhavningar'] },
      { exercise: 'kabelrodd', sets: 3, repMin: 10, repMax: 12, unit: 'reps', swaps: ['hantelrodd', 'skivstangsrodd'], home: ['hantelrodd', 'bandrodd', 'superman-rodd'] },
      { exercise: 'dips', sets: 3, repMin: 8, repMax: 12, unit: 'reps', swaps: ['armhavningar'], home: ['armhavningar', 'stoldips'] },
      { exercise: 'sidolyft', sets: 3, repMin: 12, repMax: 15, unit: 'reps', swaps: ['sidolyft-band'], home: ['sidolyft', 'sidolyft-band', 'pike-armhavningar'] },
    ],
  },
]

/** Finisher 6–8 min efter varje pass. Första som går att göra väljs. */
export const FINISHERS = {
  gym: ['roddmaskin-intervall', 'airbike-intervall', 'kb-swings'],
  hemma: ['kb-swings', 'burpee-intervall'],
}

export const SESSION_BY_ID = Object.fromEntries(PROGRAM.map((s) => [s.id, s])) as Record<ProgramSession['id'], ProgramSession>
