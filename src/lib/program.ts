export type Muscle = 'petto' | 'dorsali' | 'deltAnt' | 'deltLat' | 'deltPost' | 'bicipiti' | 'tricipiti'
/** stack = pacco pesi (tracciabile col telefono) · free = manubri/bilanciere · body = corpo libero */
export type Mode = 'stack' | 'free' | 'body'

export const MUSCLES: { id: Muscle; name: string }[] = [
  { id: 'petto', name: 'Petto' },
  { id: 'dorsali', name: 'Dorsali' },
  { id: 'deltAnt', name: 'Deltoide anteriore' },
  { id: 'deltLat', name: 'Deltoide laterale' },
  { id: 'deltPost', name: 'Deltoide posteriore' },
  { id: 'bicipiti', name: 'Bicipiti' },
  { id: 'tricipiti', name: 'Tricipiti' },
]

export interface Exercise {
  id: string
  name: string
  mode: Mode
  muscles: Partial<Record<Muscle, number>>
  sets: number
  repMin: number
  repMax: number
  step: number // kg increment
  rest: number // seconds
  bwFactor?: number // share of bodyweight moved (body mode)
  enabled: boolean
  cue: string // one line of execution focus
}

export const DEFAULT_EXERCISES: Exercise[] = [
  { id: 'chest-press', name: 'Chest press', mode: 'stack', muscles: { petto: 1, tricipiti: 0.5, deltAnt: 0.5 }, sets: 3, repMin: 6, repMax: 10, step: 5, rest: 150, enabled: true, cue: 'Scapole addotte, spingi esplosivo, 3 secondi a tornare.' },
  { id: 'lat-machine', name: 'Lat machine', mode: 'stack', muscles: { dorsali: 1, bicipiti: 0.5, deltPost: 0.25 }, sets: 3, repMin: 8, repMax: 12, step: 5, rest: 150, enabled: true, cue: 'Tira coi gomiti verso le tasche, tieni un secondo in basso.' },
  { id: 'shoulder-press', name: 'Shoulder press', mode: 'stack', muscles: { deltAnt: 1, deltLat: 0.5, tricipiti: 0.5 }, sets: 3, repMin: 6, repMax: 10, step: 5, rest: 150, enabled: true, cue: 'Gomiti leggermente avanti, niente rimbalzo in basso.' },
  { id: 'pulley', name: 'Pulley', mode: 'stack', muscles: { dorsali: 1, deltPost: 0.5, bicipiti: 0.5 }, sets: 3, repMin: 8, repMax: 12, step: 5, rest: 150, enabled: true, cue: 'Busto fermo, stringi le scapole un secondo, allunga in negativa.' },
  { id: 'trazioni', name: 'Trazioni', mode: 'body', muscles: { dorsali: 1, bicipiti: 0.5 }, sets: 2, repMin: 5, repMax: 12, step: 2.5, rest: 150, bwFactor: 1, enabled: true, cue: 'Partenza da braccia tese, petto alla sbarra, discesa lenta.' },
  { id: 'dips', name: 'Dips', mode: 'body', muscles: { tricipiti: 1, petto: 0.5, deltAnt: 0.25 }, sets: 2, repMin: 6, repMax: 15, step: 2.5, rest: 120, bwFactor: 1, enabled: true, cue: 'Busto verticale per i tricipiti, scendi finché la spalla regge.' },
  { id: 'chest-fly', name: 'Chest fly', mode: 'stack', muscles: { petto: 1 }, sets: 2, repMin: 10, repMax: 15, step: 2.5, rest: 90, enabled: true, cue: 'Massimo allungamento in apertura, stringi al centro.' },
  { id: 'lateral-raises', name: 'Alzate laterali', mode: 'free', muscles: { deltLat: 1 }, sets: 2, repMin: 12, repMax: 20, step: 1, rest: 90, enabled: true, cue: 'Mignolo leggermente alto, sali senza slancio.' },
  { id: 'pushdown', name: 'Pushdown ai cavi', mode: 'stack', muscles: { tricipiti: 1 }, sets: 2, repMin: 10, repMax: 15, step: 2.5, rest: 90, enabled: true, cue: 'Gomiti incollati ai fianchi, estensione completa.' },
  { id: 'cable-curl', name: 'Cable curl girato', mode: 'stack', muscles: { bicipiti: 1 }, sets: 2, repMin: 10, repMax: 15, step: 2.5, rest: 90, enabled: true, cue: 'Di spalle al cavo: braccio dietro al busto, bicipite in allungamento.' },
  { id: 'barbell-curl', name: 'Curl con bilanciere', mode: 'free', muscles: { bicipiti: 1 }, sets: 2, repMin: 6, repMax: 10, step: 2.5, rest: 90, enabled: true, cue: 'Niente slancio col busto, 3 secondi in discesa.' },
  { id: 'scott', name: 'Panca Scott', mode: 'free', muscles: { bicipiti: 1 }, sets: 2, repMin: 8, repMax: 12, step: 2.5, rest: 90, enabled: true, cue: 'Estensione quasi completa in basso, è lì che lavora.' },
  { id: 'strict-curl', name: 'Curl a gomiti fermi', mode: 'free', muscles: { bicipiti: 1 }, sets: 2, repMin: 10, repMax: 15, step: 1, rest: 75, enabled: true, cue: 'Gomiti bloccati, supina in salita.' },
  { id: 'flessioni', name: 'Flessioni', mode: 'body', muscles: { petto: 1, tricipiti: 0.5, deltAnt: 0.5 }, sets: 1, repMin: 10, repMax: 40, step: 2.5, rest: 60, bwFactor: 0.64, enabled: true, cue: 'Finisher: corpo rigido, petto a terra, fino al cedimento.' },
]

export const MODE_LABEL: Record<Mode, string> = {
  stack: 'Pacco pesi',
  free: 'Pesi liberi',
  body: 'Corpo libero',
}
