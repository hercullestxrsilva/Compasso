import { midiOf, type Pitch } from '../sightreading/music';
import { above, chordTones, near, ninthOf, notesOver, toneOf, type Chord, type Tone } from './chords';

/** Keys of the piano, from the lowest to the highest one. */
export type Window = readonly [low: number, high: number];
/** The left hand below middle C, and the right hand around the staff. */
export const LEFT: Window = [43, 59];
export const RIGHT: Window = [55, 79];
/** Where the bass notes go. */
export const BASS = 45;

const octave = [7, 12] as const;
/** The same notes with the lowest one an octave higher, as many times as there are notes. */
function inversionsOf(notes: Pitch[]) {
  const list = [notes];
  for (let i = 1; i < notes.length; i++) {
    const [first, ...rest] = list[i - 1];
    list.push([...rest, above(first, octave)]);
  }
  return list;
}
const span = (notes: Pitch[]) => [midiOf(notes[0]), midiOf(notes[notes.length - 1])] as const;
/** Every way to play these notes side by side inside a window. */
function positions(notes: Pitch[], [low, high]: Window) {
  return inversionsOf(notes)
    .flatMap(inversion =>
      [-3, -2, -1, 0, 1, 2, 3].map(o => inversion.map(n => ({ ...n, step: n.step + 7 * o }))),
    )
    .filter(position => span(position)[0] >= low && span(position)[1] <= high);
}
/** How far the fingers go from one position to the next. */
export const travel = (from: Pitch[], to: Pitch[]) =>
  Math.max(from.length, to.length) &&
  Array.from({ length: Math.max(from.length, to.length) }, (_, i) =>
    Math.abs(midiOf(from[Math.min(i, from.length - 1)]) - midiOf(to[Math.min(i, to.length - 1)])),
  ).reduce((sum, n) => sum + n, 0);

const byRoot = (chord: Chord, tones: readonly Tone[]) => notesOver(near(chord.root, 60), tones);
/**
 * Chords one after the other with the hand moving as little as it can. The first one starts near the middle of
 * the window, in the inversion asked for when it fits there.
 */
export function lead(
  chords: readonly Chord[],
  tonesOf: (chord: Chord) => readonly Tone[],
  window: Window,
  /** Which of the tones is at the bottom of the first chord. */
  first = 0,
): Pitch[][] {
  const middle = (window[0] + window[1]) / 2;
  const list: Pitch[][] = [];
  for (const chord of chords) {
    const notes = byRoot(chord, tonesOf(chord));
    const before = list[list.length - 1];
    const every = positions(notes, window),
      wanted = before ? [] : every.filter(p => sameNote(p[0], notes[first]));
    const options = wanted.length ? wanted : every;
    const cost = (position: Pitch[]) => {
      const [low, high] = span(position);
      const centre = Math.abs((low + high) / 2 - middle);
      // Drifting away from the middle of the hand only decides between equals.
      return before ? travel(before, position) + centre / 10 : centre;
    };
    list.push(options.reduce((best, option) => (cost(option) < cost(best) ? option : best)));
  }
  return list;
}
const sameNote = (a: Pitch, b: Pitch) => a.alter === b.alter && (a.step - b.step) % 7 === 0;

/** The bass note of a chord. */
export const bass = (chord: Chord, around = BASS) => near(chord.root, around);
/** The two notes that tell a chord apart from the others: its third and its seventh. */
export const guides = (chord: Chord): Tone[] => [toneOf(chord, 'third'), toneOf(chord, 'seventh')];
/** Everything but the root, that the other hand plays. */
export const upper = (chord: Chord): Tone[] => chordTones(chord).filter(tone => tone !== '1');
/** Third, fifth, seventh and ninth: a full chord without its root. */
export const rootless = (chord: Chord): Tone[] => [
  toneOf(chord, 'third'),
  toneOf(chord, 'fifth'),
  toneOf(chord, 'seventh'),
  ninthOf(chord),
];
