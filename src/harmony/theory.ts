import { type Pitch } from '../sightreading/music';
import { above, near } from './chords';

/**
 * Intervals and scales as formulas over the degrees of the major scale: "b3", "#4". Nothing is written for one key;
 * the notes, with the right letters, come out of the formula and the first note.
 */
const majorSteps = [0, 2, 4, 5, 7, 9, 11];
export function intervalOf(degree: string): readonly [steps: number, semitones: number] {
  const [, signs, number] = /^([b#]*)(\d+)$/.exec(degree)!;
  const steps = Number(number) - 1;
  const moved = [...signs].reduce((sum, sign) => sum + (sign === '#' ? 1 : -1), 0);
  return [steps, majorSteps[steps % 7] + 12 * Math.floor(steps / 7) + moved];
}
/** "1 b3 5" over a note that is already on the keyboard. */
export const notesOf = (root: Pitch, formula: string) =>
  formula.split(' ').map(degree => above(root, intervalOf(degree)));
/** "1 – ♭3 – 5", as it is read. */
export const formulaText = (formula: string) =>
  formula.replace(/b/g, '♭').replace(/#/g, '♯').split(' ').join(' – ');

export const intervals = [
  ['2ª menor', 'b2'],
  ['2ª maior', '2'],
  ['3ª menor', 'b3'],
  ['3ª maior', '3'],
  ['4ª justa', '4'],
  ['trítono (4ª aumentada)', '#4'],
  ['5ª justa', '5'],
  ['6ª menor', 'b6'],
  ['6ª maior', '6'],
  ['7ª menor', 'b7'],
  ['7ª maior', '7'],
  ['oitava', '8'],
] as const;
export type IntervalName = (typeof intervals)[number][0];
export const intervalNamed = (name: IntervalName) => intervals.find(i => i[0] === name)![1];

export const scaleForms = {
  major: ['maior', '1 2 3 4 5 6 7 8'],
  natural: ['menor natural', '1 2 b3 4 5 b6 b7 8'],
  harmonic: ['menor harmônica', '1 2 b3 4 5 b6 7 8'],
  melodic: ['menor melódica', '1 2 b3 4 5 6 7 8'],
  'major-five': ['pentatônica maior', '1 2 3 5 6 8'],
  'minor-five': ['pentatônica menor', '1 b3 4 5 b7 8'],
  blues: ['de blues', '1 b3 4 #4 5 b7 8'],
  ionian: ['jônio', '1 2 3 4 5 6 7 8'],
  dorian: ['dórico', '1 2 b3 4 5 6 b7 8'],
  phrygian: ['frígio', '1 b2 b3 4 5 b6 b7 8'],
  lydian: ['lídio', '1 2 3 #4 5 6 7 8'],
  mixolydian: ['mixolídio', '1 2 3 4 5 6 b7 8'],
  aeolian: ['eólio', '1 2 b3 4 5 b6 b7 8'],
  locrian: ['lócrio', '1 b2 b3 4 b5 b6 b7 8'],
  'lydian-dominant': ['lídio ♭7', '1 2 3 #4 5 6 b7 8'],
  altered: ['alterada', '1 b2 #2 3 #4 b6 b7 8'],
} as const satisfies Record<string, readonly [name: string, formula: string]>;
export type ScaleForm = keyof typeof scaleForms;
/** The modes, by the degree of the major scale where each one starts. */
export const modes = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] as const;
/** The note that tells a mode from the common major or minor scale. */
export const modeColour: Record<(typeof modes)[number], string> = {
  ionian: 'é a própria escala maior',
  dorian: 'menor com a 6ª maior',
  phrygian: 'menor com a 2ª menor',
  lydian: 'maior com a 4ª aumentada',
  mixolydian: 'maior com a 7ª menor',
  aeolian: 'é a própria escala menor natural',
  locrian: 'menor com a 2ª menor e a 5ª diminuta',
};
/** The notes of a scale, up to the octave, from the root closest to a key of the piano. */
export const scaleOn = (root: Pitch, form: ScaleForm, around = 65.5) =>
  notesOf(near(root, around), scaleForms[form][1]);
