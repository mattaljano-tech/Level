import type { Sex } from './types'

/*
 * Övningsvideor renderade i Blender. En version per kön, så att avataren
 * matchar den som tränar. Filerna ligger i public/media/exercises:
 *   {id}-{man|kvinna}.mp4         – loopande video
 *   {id}-{man|kvinna}-poster.webp – stillbild i nedersta läget
 *   {id}-{man|kvinna}-thumb.webp  – liten kvadratisk bild till kortet
 * Lägg till övningens id här när filerna finns.
 */
const WITH_MEDIA: Record<string, Sex[]> = {
  knaboj: ['man', 'kvinna'],
  'rumansk-marklyft': ['man', 'kvinna'],
  'bulgariska-utfall': ['man', 'kvinna'],
  skivstangsrodd: ['man', 'kvinna'],
  sidolyft: ['man', 'kvinna'],
  marklyft: ['man', 'kvinna'],
  gobletknaboj: ['man', 'kvinna'],
  'hantelpress-axlar': ['man', 'kvinna'],
  'gaende-utfall': ['man', 'kvinna'],
  bankpress: ['man', 'kvinna'],
  'lutande-hantelpress': ['man', 'kvinna'],
  'hip-thrust': ['man', 'kvinna'],
  armhavningar: ['man', 'kvinna'],
  dips: ['man', 'kvinna'],
  chins: ['man', 'kvinna'],
  'dead-bug': ['man', 'kvinna'],
  sidoplanka: ['man', 'kvinna'],
  'step-up': ['man', 'kvinna'],
  tempoknaboj: ['man', 'kvinna'],
  'rumansk-marklyft-hantlar': ['man', 'kvinna'],
  hantelpress: ['man', 'kvinna'],
  'omvanda-flyes': ['man', 'kvinna'],
  'pike-armhavningar': ['man', 'kvinna'],
  stoldips: ['man', 'kvinna'],
  hantelrodd: ['man', 'kvinna'],
  'marklyft-hantlar': ['man', 'kvinna'],
  'kb-marklyft': ['man', 'kvinna'],
  'kb-swings': ['man', 'kvinna'],
  'gobletknaboj-kb': ['man', 'kvinna'],
  'enbens-marklyft': ['man', 'kvinna'],
  'sidolyft-band': ['man', 'kvinna'],
  'axelpress-band': ['man', 'kvinna'],
  bandrodd: ['man', 'kvinna'],
  'facepulls-band': ['man', 'kvinna'],
  'latsdrag-band': ['man', 'kvinna'],
  'pallof-band': ['man', 'kvinna'],
  'hantelpress-golv': ['man', 'kvinna'],
  frontboj: ['man', 'kvinna'],
  'larcurl-band': ['man', 'kvinna'],
  'superman-rodd': ['man', 'kvinna'],
  ytw: ['man', 'kvinna'],
  'glidande-larcurl': ['man', 'kvinna'],
  'hip-thrust-hemma': ['man', 'kvinna'],
  larcurl: ['man', 'kvinna'],
  'pallof-press': ['man', 'kvinna'],
  latsdrag: ['man', 'kvinna'],
  facepulls: ['man', 'kvinna'],
  benpress: ['man', 'kvinna'],
  kabelrodd: ['man', 'kvinna'],
  'roddmaskin-intervall': ['man', 'kvinna'],
  'airbike-intervall': ['man', 'kvinna'],
  'burpee-intervall': ['man', 'kvinna'],
  hantelcurl: ['man', 'kvinna'],
  hammercurl: ['man', 'kvinna'],
  'lutande-hantelcurl': ['man', 'kvinna'],
  tricepsextension: ['man', 'kvinna'],
  'lutande-armhavningar': ['man', 'kvinna'],
}

export interface ExerciseMedia {
  video: string
  poster: string
  thumb: string
}

const base = `${import.meta.env.BASE_URL}media/exercises/`

/** Media för övningen i användarens kön – faller tillbaka på det andra könet om bara det finns */
export function exerciseMedia(id: string, sex: Sex): ExerciseMedia | null {
  const have = WITH_MEDIA[id]
  if (!have || have.length === 0) return null
  const s = have.includes(sex) ? sex : have[0]
  const stem = `${base}${id}-${s}`
  return { video: `${stem}.mp4`, poster: `${stem}-poster.webp`, thumb: `${stem}-thumb.webp` }
}
