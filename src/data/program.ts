import type { Focus, ProgramSession, SessionId, Slot } from './types'

/*
 * Överkropp/underkropp, fyra pass. Vid 3–5 pass/vecka roteras A→B→C→D löpande.
 * home: hemmavarianter i prioritetsordning – den första vars utrustning finns väljs.
 */
export const SPLIT_PROGRAM: ProgramSession[] = [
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

/*
 * Helkropp vid 2 pass/vecka. Med delat upplägg tränas varje kroppshalva bara en gång i veckan;
 * två helkroppspass ger dubbelt så ofta per muskel och lite mer volym på samma tid.
 * Platserna är tagna från A–D med samma byten och hemmavarianter.
 */
const slotOf = (id: SessionId, exercise: string, patch: Partial<Slot> = {}): Slot => {
  const s = SPLIT_PROGRAM.find((p) => p.id === id)!.slots.find((sl) => sl.exercise === exercise)!
  return { ...s, ...patch }
}

export const FULLBODY_PROGRAM: ProgramSession[] = [
  {
    id: 'H1',
    title: 'Helkropp',
    focus: 'Knäböj och bänk',
    slots: [
      slotOf('A', 'knaboj', { sets: 4 }),
      slotOf('B', 'bankpress', { sets: 4 }),
      slotOf('A', 'rumansk-marklyft'),
      slotOf('B', 'latsdrag'),
      slotOf('A', 'pallof-press', { sets: 2 }),
    ],
  },
  {
    id: 'H2',
    title: 'Helkropp',
    focus: 'Höft och drag',
    slots: [
      slotOf('C', 'hip-thrust', { sets: 3 }),
      slotOf('A', 'bulgariska-utfall'),
      slotOf('D', 'lutande-hantelpress'),
      slotOf('D', 'kabelrodd', { sets: 4 }),
      slotOf('B', 'hantelpress-axlar'),
    ],
  },
]

/*
 * Fokusval: en extra övning (ca 3 set) i två av passen, ungefär 6 extra set i veckan.
 * Läggs sist i passet så att platsernas ordning – och loggade set – aldrig flyttas.
 * add: [delat pass, platser]. Vid helkropp går första paret till H1 och andra till H2.
 * plusSet: övningar som får ett extra set där de finns.
 */
const opt = (slot: Omit<Slot, 'optional'>): Slot => ({ ...slot, optional: true })

export const FOCUS_SLOTS: Record<Exclude<Focus, 'helhet'>, { add: [SessionId, Slot[]][]; plusSet?: string[] }> = {
  armar: {
    add: [
      [
        'B',
        [
          opt({ exercise: 'hantelcurl', sets: 3, repMin: 10, repMax: 15, unit: 'reps', swaps: ['hammercurl', 'curl-band'], home: ['hantelcurl', 'curl-band'] }),
          opt({ exercise: 'tricepsextension', sets: 3, repMin: 10, repMax: 15, unit: 'reps', swaps: [], home: ['tricepsextension', 'stoldips'] }),
        ],
      ],
      ['D', [opt({ exercise: 'lutande-hantelcurl', sets: 3, repMin: 8, repMax: 12, unit: 'reps', swaps: ['hammercurl', 'hantelcurl'], home: ['lutande-hantelcurl', 'hammercurl', 'curl-band'] })]],
    ],
  },
  brost: {
    plusSet: ['bankpress', 'lutande-hantelpress'],
    add: [
      ['B', []],
      ['D', [opt({ exercise: 'armhavningar', sets: 2, repMin: 8, repMax: 20, unit: 'reps', swaps: ['lutande-armhavningar'], home: ['armhavningar'] })]],
    ],
  },
  axlar: {
    add: [
      ['B', [opt({ exercise: 'sidolyft', sets: 3, repMin: 12, repMax: 15, unit: 'reps', swaps: ['sidolyft-band'], home: ['sidolyft', 'sidolyft-band'] })]],
      ['D', [opt({ exercise: 'omvanda-flyes', sets: 3, repMin: 12, repMax: 15, unit: 'reps', swaps: ['facepulls'], home: ['omvanda-flyes', 'facepulls-band', 'ytw'] })]],
    ],
  },
  rumpa: {
    add: [
      ['A', [opt({ exercise: 'hip-thrust', sets: 3, repMin: 10, repMax: 15, unit: 'reps', swaps: ['hip-thrust-hemma'], home: ['hip-thrust-hemma'] })]],
      ['C', [opt({ exercise: 'hoftabduktion', sets: 3, repMin: 12, repMax: 20, unit: 'reps/sida', swaps: [], home: ['hoftabduktion'] })]],
    ],
  },
  rygg: {
    add: [
      ['B', [opt({ exercise: 'brostodd-hantelrodd', sets: 3, repMin: 10, repMax: 12, unit: 'reps', swaps: ['kabelrodd', 'hantelrodd'], home: ['brostodd-hantelrodd', 'hantelrodd', 'bandrodd', 'superman-rodd'] })]],
      ['D', [opt({ exercise: 'facepulls', sets: 3, repMin: 12, repMax: 15, unit: 'reps', swaps: ['omvanda-flyes'], home: ['facepulls-band', 'omvanda-flyes', 'ytw'] })]],
    ],
  },
}

/*
 * Programmet som gäller just nu – byggs om av configureProgram (logic/program.ts) när profilen
 * laddas eller ändras: helkropp vid 2 pass/vecka, annars A–D, och fokusval inlagt.
 * SESSION_BY_ID innehåller alltid alla pass så att gamla pass i historiken går att slå upp.
 */
export const PROGRAM: ProgramSession[] = [...SPLIT_PROGRAM]

export const SESSION_BY_ID = Object.fromEntries([...SPLIT_PROGRAM, ...FULLBODY_PROGRAM].map((s) => [s.id, s])) as Record<SessionId, ProgramSession>
