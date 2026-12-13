/**
 * Klarspråk för övningar med engelska eller okända namn.
 * Visas som en kort rad under namnet, så att man vet vad det är utan att öppna övningen.
 */
const PLAIN: Record<string, string> = {
  'rumansk-marklyft': 'Fäll framåt i höften – baksida lår',
  'rumansk-marklyft-hantlar': 'Fäll framåt i höften – baksida lår',
  'enbens-marklyft': 'Fäll framåt på ett ben – balans och baksida',
  'pallof-press': 'Stå emot vridning med kabel – bålen',
  'pallof-band': 'Stå emot vridning med band – bålen',
  'pike-armhavningar': 'Armhävningar med höften högt – axlarna',
  latsdrag: 'Dra stången ned mot bröstet – ryggen',
  'latsdrag-band': 'Dra bandet ned mot bröstet – ryggen',
  chins: 'Räckhäv, handflatorna mot dig',
  facepulls: 'Dra repet mot ansiktet – baksida axlar',
  'facepulls-band': 'Dra bandet mot ansiktet – baksida axlar',
  'omvanda-flyes': 'Framåtlutad, lyft armarna ut åt sidan',
  ytw: 'Liggande armlyft i tre former – övre ryggen',
  'hip-thrust': 'Höftlyft med ryggen mot en bänk – säte',
  'hip-thrust-hemma': 'Höftlyft med ryggen mot soffan – säte',
  'step-up': 'Kliv upp på en låda eller stol',
  'dead-bug': 'Ryggliggande, sträck ut motsatt arm och ben – bålen',
  dips: 'Pressa dig upp mellan två stöd – bröst och armar',
  stoldips: 'Pressa dig upp med händerna på stolar – armar',
  'superman-rodd': 'Magliggande rodd utan vikter – ryggen',
  'airbike-intervall': 'Cykel där armarna också jobbar',
  'kb-swings': 'Sving med kettlebell från höften',
  'burpee-intervall': 'Ned på golvet och upp med ett hopp',
  'tempoknaboj': 'Långsamma knäböj utan vikt',
  'lutande-hantelcurl': 'Sittande curl på lutad bänk – biceps',
  hammercurl: 'Curl med tummen uppåt – biceps och underarm',
  tricepsextension: 'Liggande, böj bara armbågen – baksida arm',
  'hoftabduktion': 'Liggande sidolyft med benet – sidan av sätet',
  'varldens-basta-stretch': 'Utfall med vridning – höft och övre rygg',
  'hoft-9090': 'Sittande höftrörlighet, knäna fälls från sida till sida',
  'oppna-boken': 'Liggande vridning – övre ryggen',
  'band-pull-apart': 'Dra isär ett gummiband – baksida axlar',
  'tandemgang': 'Gå häl mot tå – balans',
}

export function plainOf(id: string): string | undefined {
  return PLAIN[id]
}
