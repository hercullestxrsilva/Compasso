import {
  chordText,
  isBlackKey,
  letterOf,
  letters,
  midiOf,
  pitchName,
  signatureAlter,
  type Pitch,
} from '../sightreading/music';
import { scales } from '../warmups/scale-book';

/** White keys and semitones between two notes: a third is [2, 4] or [2, 3], whatever the key. */
type Interval = readonly [steps: number, semitones: number];
const intervals = {
  '1': [0, 0],
  '2': [1, 2],
  b3: [2, 3],
  '3': [2, 4],
  '4': [3, 5],
  b5: [4, 6],
  '5': [4, 7],
  '#5': [4, 8],
  '6': [5, 9],
  bb7: [6, 9],
  b7: [6, 10],
  '7': [6, 11],
  '8': [7, 12],
  b9: [8, 13],
  '9': [8, 14],
  '#9': [8, 15],
  b10: [9, 15],
  '10': [9, 16],
  '11': [10, 17],
  '#11': [10, 18],
  b13: [12, 20],
  '13': [12, 21],
} as const satisfies Record<string, Interval>;
export type Tone = keyof typeof intervals;

/** Chord types, with the symbols most used in Brazil: C7M, Cm7, C7, Cm7(b5), C°. */
const qualities = {
  major: ['', ['1', '3', '5'], 'maior'],
  minor: ['m', ['1', 'b3', '5'], 'menor'],
  diminished: ['m(b5)', ['1', 'b3', 'b5'], 'diminuto'],
  maj7: ['7M', ['1', '3', '5', '7'], 'maior com sétima maior'],
  dom7: ['7', ['1', '3', '5', 'b7'], 'maior com sétima menor'],
  min7: ['m7', ['1', 'b3', '5', 'b7'], 'menor com sétima'],
  half: ['m7(b5)', ['1', 'b3', 'b5', 'b7'], 'meio-diminuto'],
  dim7: ['°', ['1', 'b3', 'b5', 'bb7'], 'diminuto com sétima'],
  min6: ['m6', ['1', 'b3', '5', '6'], 'menor com sexta'],
  dom7b9: ['7(b9)', ['1', '3', '5', 'b7', 'b9'], 'dominante com nona menor'],
  augmented: ['(#5)', ['1', '3', '#5'], 'aumentado'],
  sus4: ['sus4', ['1', '4', '5'], 'com quarta suspensa'],
  sus2: ['sus2', ['1', '2', '5'], 'com segunda suspensa'],
  maj6: ['6', ['1', '3', '5', '6'], 'maior com sexta'],
  maj9: ['7M(9)', ['1', '3', '5', '7', '9'], 'maior com sétima maior e nona'],
  min9: ['m7(9)', ['1', 'b3', '5', 'b7', '9'], 'menor com sétima e nona'],
  min11: ['m7(11)', ['1', 'b3', '5', 'b7', '11'], 'menor com sétima e décima primeira'],
  dom9: ['7(9)', ['1', '3', '5', 'b7', '9'], 'dominante com nona'],
  dom13: ['7(13)', ['1', '3', '5', 'b7', '13'], 'dominante com décima terceira'],
  dom7s11: ['7(#11)', ['1', '3', '5', 'b7', '#11'], 'dominante com décima primeira aumentada'],
  dom13b9: ['7(b9,13)', ['1', '3', '5', 'b7', 'b9', '13'], 'dominante com nona menor e décima terceira'],
  dom7alt: ['7(#9,b13)', ['1', '3', 'b7', '#9', 'b13'], 'dominante alterado'],
} as const satisfies Record<string, readonly [suffix: string, tones: readonly Tone[], name: string]>;
export type Quality = keyof typeof qualities;

/** The octave of a root has no meaning until the chord is placed on the keyboard. */
export interface Chord {
  root: Pitch;
  quality: Quality;
}
/** What a chord does in the key: rest, movement or tension. */
export type Role = 'tonic' | 'subdominant' | 'dominant';
export const roleNames: Record<Role, string> = {
  tonic: 'Tônica',
  subdominant: 'Subdominante',
  dominant: 'Dominante',
};

/** The note at an interval from another one, spelled with the right letter. */
export function above(from: Pitch, [steps, semitones]: Interval): Pitch {
  const step = from.step + steps;
  return { step, alter: midiOf(from) + semitones - midiOf({ step, alter: 0 }) };
}
export const chordTones = (chord: Chord): readonly Tone[] => qualities[chord.quality][1];
export const qualityName = (chord: Chord) => qualities[chord.quality][2];
/** Whether a tone belongs to the chord as "the third", "the seventh", whatever its size. */
const kinds: Record<'third' | 'fifth' | 'seventh', readonly Tone[]> = {
  third: ['3', 'b3'],
  fifth: ['5', 'b5', '#5'],
  seventh: ['7', 'b7', 'bb7', '6'],
};
export const toneOf = (chord: Chord, kind: keyof typeof kinds): Tone =>
  chordTones(chord).find(tone => kinds[kind].includes(tone)) ?? '1';
/** The ninth that goes with the chord: minor over a dominant that asks for it. */
export const ninthOf = (chord: Chord): Tone => (chord.quality === 'dom7b9' ? 'b9' : '9');

/** Notes of a chord over a root that is already on the keyboard. */
export const notesOver = (root: Pitch, tones: readonly Tone[]) =>
  tones.map(tone => above(root, intervals[tone]));

/** The octave of a note that is closest to a key of the piano; between two, the lower one. */
export function near(note: Pitch, midi: number): Pitch {
  const low = { step: letterOf(note.step), alter: note.alter };
  const octaves = Math.ceil((midi - midiOf(low)) / 12 - 0.5);
  return { ...low, step: low.step + 7 * octaves };
}
/** Around middle C, root at the bottom: how a chord is shown and heard by itself. */
export const closed = (chord: Chord, around = 62) => notesOver(near(chord.root, around), chordTones(chord));

const signs: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: '##' };
/** "Bm7(b5)", as it is typed. */
export const symbolOf = ({ root, quality }: Chord) =>
  `${letters[letterOf(root.step)]}${signs[root.alter]}${qualities[quality][0]}`;
/** "B♭m7(♭5)", as it is read. */
export const nameOf = (chord: Chord) => chordText(symbolOf(chord));
/** "Si Ré Fá Lá". */
export const spell = (chord: Chord) => closed(chord).map(pitchName);

/** Nobody writes a chord on E double flat: it goes to D. */
export function plain(root: Pitch): Pitch {
  if (Math.abs(root.alter) < 2) return root;
  const step = root.step + Math.sign(root.alter);
  return { step, alter: midiOf(root) - midiOf({ step, alter: 0 }) };
}

/** The twelve major keys of the section, sharps first. */
export const harmonyKeys = scales.filter(s => s.mode === 'major').map(s => s.tonic);

/** The same keys clockwise around the circle of fifths, from C at the top. */
export const circleKeys = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const;
/** The key some steps away in the circle: 1 is a fifth above, -1 a fifth below. */
export const inCircle = (key: string, steps: number): string =>
  circleKeys[(((circleKeys.indexOf(key as (typeof circleKeys)[number]) + steps) % 12) + 12) % 12];

/** A note of the scale: 1 is the tonic, 8 its octave, 0 the note below it. */
export function scaleNote(key: string, tonic: Pitch, degree: number): Pitch {
  const step = tonic.step + degree - 1;
  return { step, alter: signatureAlter(key, step) };
}
const tonicOf = (key: string): Pitch => {
  const step = letters.indexOf(key[0] as (typeof letters)[number]);
  return { step, alter: signatureAlter(key, step) };
};
export const degreeRoot = (key: string, degree: number) => scaleNote(key, tonicOf(key), degree);

export const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
export const degrees = [1, 2, 3, 4, 5, 6, 7] as const;
export type Degree = (typeof degrees)[number];
const triads: Quality[] = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'diminished'];
const tetrads: Quality[] = ['maj7', 'min7', 'min7', 'maj7', 'dom7', 'min7', 'half'];
const roles: Role[] = ['tonic', 'subdominant', 'tonic', 'subdominant', 'dominant', 'tonic', 'dominant'];
export const roleOf = (degree: Degree) => roles[degree - 1];

/** The chord that the notes of the major scale form on a degree, with three or four notes. */
export const triad = (key: string, degree: Degree): Chord => ({
  root: degreeRoot(key, degree),
  quality: triads[degree - 1],
});
export const tetrad = (key: string, degree: Degree): Chord => ({
  root: degreeRoot(key, degree),
  quality: tetrads[degree - 1],
});
/** The degree with its chord type: "IIm7", "VIIm(♭5)". */
export const numeralOf = (degree: Degree, { quality }: Chord) =>
  numerals[degree - 1] + chordText(qualities[quality][0]);

/** A dominant seventh chord on a degree, inside the key or not: the V7, and the chords of the blues. */
export const seventhOn = (key: string, degree: Degree): Chord => ({
  root: degreeRoot(key, degree),
  quality: 'dom7',
});
/** The dominant that leads to a chord: a fifth above it. */
export const dominantOf = ({ root }: Chord): Chord => ({
  root: plain(above(root, intervals['5'])),
  quality: 'dom7',
});
/** As musicians write the root of a chord from outside the key: E and B, not F♭ and C♭. */
function usual(note: Pitch): Pitch {
  const flat = plain(note);
  const white = flat.alter === -1 && !isBlackKey(midiOf(flat));
  return white ? { step: flat.step - 1, alter: 0 } : flat;
}
/** The substitute of that dominant: a semitone above the chord where it arrives. */
export const substituteTo = ({ root }: Chord): Chord => ({
  root: usual(above(root, [1, 1])),
  quality: 'dom7',
});

/** Chords that a major key borrows from the minor key with the same tonic. */
const borrowings = {
  IVm: [[3, 5], 'min6'],
  '♭III': [[2, 3], 'maj7'],
  '♭VI': [[5, 8], 'maj7'],
  '♭VII': [[6, 10], 'dom7'],
  'IIm7(♭5)': [[1, 2], 'half'],
} as const satisfies Record<string, readonly [Interval, Quality]>;
export type Borrowed = keyof typeof borrowings;
export const borrowedDegrees = Object.keys(borrowings) as Borrowed[];
export const borrowed = (key: string, degree: Borrowed): Chord => ({
  root: usual(above(degreeRoot(key, 1), borrowings[degree][0])),
  quality: borrowings[degree][1],
});
/** The two notes of tension that a dominant shares with its substitute, and how they are written in each one. */
export function sharedTension(five: Chord, sub: Chord) {
  const guidesOf = (chord: Chord) => {
    const [, third, , seventh] = closed(chord);
    return [third, seventh];
  };
  const [third, seventh] = guidesOf(five);
  const other = (note: Pitch) => guidesOf(sub).find(p => midiOf(p) % 12 === midiOf(note) % 12)!;
  return [third, seventh]
    .map(note => {
      const [here, there] = [pitchName(note), pitchName(other(note))];
      return here === there ? here : `${here} (o mesmo que ${there})`;
    })
    .join(' e ');
}
/** The diminished chord a semitone above a root, which leads up to the next one. */
export const passingOn = ({ root }: Chord): Chord => ({
  root: { ...root, alter: root.alter + 1 },
  quality: 'dim7',
});

/** The relative minor key, that shares the signature. */
export const relativeMinor = (key: string) => {
  const { step, alter } = degreeRoot(key, 6);
  return `${letters[letterOf(step)]}${signs[alter]}m`;
};
const minorTetrads: Quality[] = ['min7', 'half', 'maj7', 'min7', 'dom7', 'maj7', 'dim7'];
/**
 * The chords most used in the relative minor: the ones of its natural scale, and on V and VII the ones of the
 * harmonic scale, whose raised seventh gives a real dominant (E7 in A minor).
 */
export function minorTetrad(key: string, degree: Degree): Chord {
  // The sixth of the major key is the tonic of its relative minor.
  const root = degreeRoot(key, ((degree + 4) % 7) + 1);
  const raised = degree === 7 ? { ...root, alter: root.alter + 1 } : root;
  return { root: raised, quality: minorTetrads[degree - 1] };
}
