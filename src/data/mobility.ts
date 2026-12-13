/*
 * Korta pass för rörlighet och balans, 7–9 minuter. Ligger utanför A–D-rotationen,
 * påverkar inte progressionen och räknas inte mot veckomålet för styrkepass.
 * seconds = hålltid eller tid per sida (timer), annars görs antalet i dose.
 */
export interface MobilityStep {
  exercise: string
  dose: string
  /** Timer i sekunder. perSide = timern körs en gång per sida. */
  seconds?: number
  perSide?: boolean
}

export interface MobilityRoutine {
  id: string
  title: string
  minutes: number
  sub: string
  steps: MobilityStep[]
}

export const MOBILITY: MobilityRoutine[] = [
  {
    id: 'hoft-rygg',
    title: 'Höft och rygg',
    minutes: 8,
    sub: 'Höfter, bröstrygg och baksida lår – bra före underkroppspass',
    steps: [
      { exercise: 'katt-ko', dose: '60 sekunder', seconds: 60 },
      { exercise: 'varldens-basta-stretch', dose: '5 per sida' },
      { exercise: 'hoft-9090', dose: '60 sekunder', seconds: 60 },
      { exercise: 'oppna-boken', dose: '8 per sida' },
      { exercise: 'baksida-band', dose: '45 sekunder per ben', seconds: 45, perSide: true },
      { exercise: 'djup-knaboj-hall', dose: 'Håll 45 sekunder', seconds: 45 },
    ],
  },
  {
    id: 'axlar',
    title: 'Axlar och bröstrygg',
    minutes: 7,
    sub: 'Hållning och axlar – bra före överkroppspass',
    steps: [
      { exercise: 'vagg-anglar', dose: '10 lyft' },
      { exercise: 'oppna-boken', dose: '8 per sida' },
      { exercise: 'band-pull-apart', dose: '15 lyft' },
      { exercise: 'brostrygg-extension', dose: '8 lyft' },
      { exercise: 'brost-dorrkarm', dose: '30 sekunder per sida', seconds: 30, perSide: true },
    ],
  },
  {
    id: 'balans',
    title: 'Balans och fotleder',
    minutes: 9,
    sub: 'Enbensstabilitet och viktförflyttning – för knän, fötter och vardagen',
    steps: [
      { exercise: 'kna-mot-vagg', dose: '10 per sida' },
      { exercise: 'enbensstaende', dose: '30 sekunder per ben', seconds: 30, perSide: true },
      { exercise: 'tandemgang', dose: '2 × 10 steg' },
      { exercise: 'enbens-tahavning', dose: '10 per ben' },
      { exercise: 'enbens-rackning', dose: '5 per riktning och ben' },
      { exercise: 'step-down', dose: '8 per ben' },
    ],
  },
]

export const MOBILITY_KEY = 'mobilityLog'

export interface MobilityLog {
  date: string
  routine: string
}
