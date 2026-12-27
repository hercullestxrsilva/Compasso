import type { ScaleMode } from '../domain';
import type { Book, BookPiece } from '../sightreading/book';
import type { Reading } from '../sightreading/model';
import { letterOf, letters, octaveOf, signatureAlter } from '../sightreading/music';
import { isMinor, keyOrder, scaleTitle } from './scales';

/**
 * The scales of Aquecimento, written by the app as a technique book, so that the same desk draws them and checks
 * each note. In eighth notes, with the usual fingering of the piano methods.
 */
export const SCALE_BOOK = 'escalas';

/**
 * What the hands do. Thirds: the left hand on the tonic, the right one a third (and an octave) above. Sixths: the
 * right hand on the tonic, the left one a sixth below. Double thirds: each hand plays two notes at a time.
 * Contrary: both leave the same key, outwards and back.
 */
export type ScalePattern = 'octaves' | 'thirds' | 'sixths' | 'double-thirds' | 'contrary';
/** The letter of each pattern in the number of a scale, and how it goes after the name of the key. */
const patterns: Record<ScalePattern, readonly [code: string, title: string]> = {
  octaves: ['', ''],
  thirds: ['t', ' em terças'],
  sixths: ['s', ' em sextas'],
  'double-thirds': ['d', ' em terças duplas'],
  contrary: ['c', ' em movimento contrário'],
};

export interface ScaleChoices {
  pattern: ScalePattern;
  octaves: 1 | 2;
  /** Octaves between the hands, where the pattern does not say it. */
  apart: 1 | 2;
  /** Fingers on every note, or only where the hand turns and at the ends. */
  allFingers: boolean;
}
export const defaultScaleChoices: ScaleChoices = {
  pattern: 'octaves',
  octaves: 2,
  apart: 1,
  allFingers: false,
};
/** The patterns where the hands may be one or two octaves apart. */
export const hasDistance = (pattern: ScalePattern) => pattern === 'octaves' || pattern === 'double-thirds';
/** Thirds in one hand have several fingerings: the app does not choose one. */
export const hasFingers = (pattern: ScalePattern) => pattern !== 'double-thirds';
/** Where the metronome starts, in quarter notes, until the student has a tempo for the scale. */
export const SCALE_BPM = 60;

const majorTonics = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const minorTonics = [
  ...['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'],
  ...['D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab'],
];
export const scaleModes: ScaleMode[] = ['major', 'natural-minor', 'harmonic-minor', 'melodic-minor'];
export interface Scale {
  tonic: string;
  mode: ScaleMode;
}
/** Every scale of the app, form by form, in the order of the key picker. */
export const scales: readonly Scale[] = scaleModes.flatMap(mode =>
  [...(isMinor(mode) ? minorTonics : majorTonics)]
    .sort((a, b) => keyOrder(a, mode) - keyOrder(b, mode))
    .map(tonic => ({ tonic, mode })),
);

/** "F#-harmonic-minor"; it names the scale in the address. */
export const scaleId = ({ tonic, mode }: Scale) => `${tonic}-${mode}`;
/** Number of the scale in the book and in the results: each extension and pattern is another exercise. */
export function scaleNumber(id: string, { octaves, pattern }: Pick<ScaleChoices, 'octaves' | 'pattern'>) {
  const code = `${octaves === 1 ? 1 : ''}${patterns[pattern][0]}`;
  return code ? `${id}-${code}` : id;
}
export const scaleOfNumber = (number: string) =>
  scales.find(s => scaleId(s) === number.replace(/-(1|1?[tsdc])$/, ''));

/**
 * Fingers of one hand going up: the first notes when they are not the usual ones, the seven notes that repeat in
 * each octave, from the tonic, and the note at the top. Going down is the same way back.
 */
type Fingering = readonly [start: string, octave: string, top: string];
interface Fingers {
  up: Fingering;
  down?: Fingering;
}
const plainRight: Fingering = ['', '1231234', '5'],
  plainLeft: Fingering = ['5', '1432132', '1'];
const right: Record<'major' | 'minor', Record<string, Fingering>> = {
  major: {
    F: ['', '1234123', '4'],
    Bb: ['2', '4123123', '4'],
    Eb: ['2', '3123412', '3'],
    Ab: ['23', '3412312', '3'],
    Db: ['', '2312341', '2'],
    'F#': ['', '2341231', '2'],
  },
  minor: {
    F: ['', '1234123', '4'],
    Bb: ['2', '4123123', '4'],
    Eb: ['2', '3123412', '3'],
    Ab: ['', '3412312', '3'],
    'C#': ['', '3412312', '3'],
    'F#': ['', '3412312', '3'],
  },
};
const left: Record<'major' | 'minor', Record<string, Fingering>> = {
  major: {
    B: ['4', '1321432', '1'],
    'F#': ['', '4321321', '2'],
    Db: ['', '3214321', '2'],
    Ab: ['', '3214321', '2'],
    Eb: ['', '3214321', '2'],
    Bb: ['', '3214321', '2'],
  },
  minor: {
    B: ['4', '1321432', '1'],
    'F#': ['', '4321321', '2'],
    'C#': ['', '3214321', '2'],
    Ab: ['', '3214321', '2'],
    Eb: ['', '2143213', '2'],
    Bb: ['', '2132143', '2'],
  },
};
/** The same keys have the same fingers: only one of the two names is in the tables. */
const enharmonic: Record<string, string> = { 'G#': 'Ab', 'D#': 'Eb', 'A#': 'Bb' };
const melodicUp: Fingering = ['34', '2312341', '3'];
const thirdOnTop: Fingering = ['', '3213214', '3'];

function fingersOf({ tonic, mode }: Scale, hand: 'right' | 'left'): Fingers {
  const key = isMinor(mode) ? (enharmonic[tonic] ?? tonic) : tonic,
    table = (hand === 'right' ? right : left)[isMinor(mode) ? 'minor' : 'major'];
  const usual = table[key] ?? (hand === 'right' ? plainRight : plainLeft);
  if (mode === 'melodic-minor' && hand === 'right' && (key === 'C#' || key === 'F#'))
    return { up: melodicUp, down: usual };
  if (hand === 'left' && key === 'Ab') {
    if (mode === 'natural-minor') return { up: thirdOnTop };
    if (mode === 'melodic-minor') return { up: [usual[0], usual[1], thirdOnTop[2]], down: thirdOnTop };
  }
  return { up: usual };
}

interface Note {
  /** One note or, in double thirds, two. */
  pitches: { step: number; alter: number; raised: boolean }[];
  finger: number;
  shown: boolean;
}
/** Semitones that the form adds to a degree (0 = tonic) of the natural scale. */
function raised(mode: ScaleMode, degree: number, up: boolean) {
  if (mode === 'harmonic-minor') return degree === 6 ? 1 : 0;
  return mode === 'melodic-minor' && up && degree >= 5 ? 1 : 0;
}

/** Where a hand goes, in degrees from its own tonic (`root`): from one end to the other, and back. */
interface Path {
  root: number;
  from: number;
  to: number;
}
/** The notes of one hand, with the fingers to print. */
function notesOf(scale: Scale, hand: 'right' | 'left', path: Path, choices: ScaleChoices): Note[] {
  const { tonic, mode } = scale,
    { root, from, to } = path,
    { up, down = up } = fingersOf(scale, hand),
    key = isMinor(mode) ? `${tonic}m` : tonic,
    fingered = hasFingers(choices.pattern),
    outwards = hand === 'right' ? 1 : -1;
  const [low, high] = [Math.min(from, to), Math.max(from, to)];
  const usual = (degree: number, [start, octave, top]: Fingering) =>
    Number(degree === high && degree % 7 === 0 ? top : (low === 0 && start[degree]) || octave[degree % 7]);
  const fingerOf = (degree: number, rising: boolean) => {
    const finger = usual(degree, rising ? up : down);
    // At the far end of the hand there is nothing to pass the thumb for: the next finger plays it.
    return finger === 1 && degree % 7 && degree === (hand === 'right' ? high : low)
      ? 1 + Math.max(usual(degree - outwards, up), usual(degree - outwards, down))
      : finger;
  };
  const noteAt = (degree: number, rising: boolean): Note => ({
    pitches: (choices.pattern === 'double-thirds' ? [degree, degree + 2] : [degree]).map(d => {
      const change = raised(mode, d % 7, rising);
      return { step: root + d, alter: signatureAlter(key, root + d) + change, raised: change > 0 };
    }),
    finger: fingerOf(degree, rising),
    shown: fingered && choices.allFingers,
  });
  const size = high - low,
    rising = to > from,
    way = rising ? 1 : -1;
  const notes = [
    ...Array.from({ length: size + 1 }, (_, i) => noteAt(from + i * way, rising)),
    ...Array.from({ length: size }, (_, i) => noteAt(to - (i + 1) * way, !rising)),
  ];
  if (choices.allFingers || !fingered) return notes;
  // Next to each other the fingers follow the keys; where they do not, the hand turns over the thumb.
  notes.forEach((note, i) => {
    const next = notes[i + 1];
    if (i === 0 || i === size || !next) note.shown = true;
    if (next && next.finger - note.finger !== (next.pitches[0].step - note.pitches[0].step) * outwards)
      note.shown = next.shown = true;
  });
  return notes;
}

const signs: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' };
/** One hand in the text of the books: bars of eight eighth notes, and a long one at the end. */
function lineOf(notes: Note[], scale: Scale, octaves: number, clefs: Record<number, string>) {
  const key = isMinor(scale.mode) ? `${scale.tonic}m` : scale.tonic;
  const bars: string[] = [];
  /** Signs already written in the bar, and the letters that the melodic minor raised on the way up. */
  let written = new Map<number, number>();
  const lifted = new Set<number>();
  notes.forEach(({ pitches, finger, shown }, i) => {
    if (i % 8 === 0) {
      bars.push(clefs[bars.length] ?? '');
      written = new Map();
    }
    const names = pitches.map(({ step, alter, raised }) => {
      const letter = letterOf(step);
      // Coming down, the melodic minor cancels what it raised, even where the bar line already did.
      const back = scale.mode === 'melodic-minor' && !raised && lifted.delete(letter);
      if (raised) lifted.add(letter);
      const sign = back || (written.get(step) ?? signatureAlter(key, step)) !== alter ? signs[alter] : '';
      written.set(step, alter);
      return `${letters[letter].toLowerCase()}${sign}${octaveOf(step)}`;
    });
    const length = i < notes.length - 1 ? 'e' : octaves === 1 ? 'q' : 'h';
    bars[bars.length - 1] +=
      ` ${names.length > 1 ? `[${names.join(',')}]` : names[0]}${length}${shown ? `/${finger}` : ''}`;
  });
  return bars.join(' |').trim();
}

const signatureLetters = ['f', 'c', 'g', 'd', 'a', 'e', 'b'];
/** Signs beside the clef, in the order they are printed. */
export function signature(key: string) {
  const alterOf = (letter: string) =>
    signatureAlter(key, letters.indexOf(letter.toUpperCase() as (typeof letters)[number]));
  const sharps = signatureLetters.filter(letter => alterOf(letter) > 0),
    flats = [...signatureLetters].reverse().filter(letter => alterOf(letter) < 0);
  return [...sharps.map(letter => `${letter}#`), ...flats.map(letter => `${letter}b`)];
}

/** G2, the lowest line of the bass staff. */
const BASS_LINE = 18;
function pieceOf(scale: Scale, choices: ScaleChoices): BookPiece {
  const { tonic, mode } = scale,
    { pattern, octaves } = choices,
    size = 7 * octaves;
  const letter = letters.indexOf(tonic[0] as (typeof letters)[number]);
  // Around the middle of the piano: from G on, the right hand starts under middle C. A third above it, from E on.
  const lower = letter >= (pattern === 'thirds' && octaves === 2 ? 2 : 4);
  const start = letter + 7 * (lower ? 3 : 4);
  const paths: Record<ScalePattern, readonly [right: Path, left: Path]> = {
    octaves: [
      { root: start, from: 0, to: size },
      { root: start - 7 * choices.apart, from: 0, to: size },
    ],
    'double-thirds': [
      { root: start, from: 0, to: size },
      { root: start - 7 * choices.apart, from: 0, to: size },
    ],
    thirds: [
      { root: start, from: 2, to: size + 2 },
      { root: start - 7, from: 0, to: size },
    ],
    sixths: [
      { root: start, from: 0, to: size },
      { root: start - 7, from: 2, to: size + 2 },
    ],
    contrary: [
      { root: start, from: 0, to: size },
      { root: start - size, from: size, to: 0 },
    ],
  };
  const [right, left] = paths[pattern];
  const line = (hand: 'right' | 'left', path: Path, clefs: Record<number, string> = {}) =>
    lineOf(notesOf(scale, hand, path, choices), scale, octaves, clefs);
  // One octave below the right hand, two octaves go far above the bass staff.
  const high = octaves === 2 && left.root + Math.min(left.from, left.to) >= BASS_LINE;
  return {
    number: scaleNumber(scaleId(scale), choices),
    title: scaleTitle(tonic, mode) + patterns[pattern][1],
    meter: '4/4',
    signature: signature(isMinor(mode) ? `${tonic}m` : tonic),
    right: line('right', right),
    left: line('left', left, high ? { 1: ' @g', 3: ' @f' } : {}),
  };
}

export const scaleBook = (choices: ScaleChoices): Book => ({
  id: SCALE_BOOK,
  title: 'Escalas',
  use: 'warmup',
  pieces: scales.map(scale => pieceOf(scale, choices)),
  createdAt: '',
});

/** When each scale was last played, whatever its extension and pattern. */
export function scalesPlayed(readings: Pick<Reading, 'book' | 'piece' | 'createdAt'>[]) {
  const last = new Map<string, string>();
  for (const { book, piece, createdAt } of readings) {
    const scale = book === SCALE_BOOK && piece && scaleOfNumber(piece);
    if (scale && createdAt > (last.get(scaleId(scale)) ?? '')) last.set(scaleId(scale), createdAt);
  }
  return last;
}

const CHOICES_KEY = 'compasso.scales';
/** Saved choices; anything unknown falls back to the default. */
export function parseScaleChoices(raw: string | null): ScaleChoices {
  let saved: Partial<Record<keyof ScaleChoices, unknown>> = {};
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (value && typeof value === 'object') saved = value;
  } catch {
    /* Start from the defaults. */
  }
  const span = (value: unknown, fallback: 1 | 2) => (value === 1 || value === 2 ? value : fallback);
  return {
    pattern:
      typeof saved.pattern === 'string' && Object.hasOwn(patterns, saved.pattern)
        ? (saved.pattern as ScalePattern)
        : defaultScaleChoices.pattern,
    octaves: span(saved.octaves, defaultScaleChoices.octaves),
    apart: span(saved.apart, defaultScaleChoices.apart),
    allFingers: saved.allFingers === true,
  };
}
export function loadScaleChoices() {
  try {
    return parseScaleChoices(localStorage.getItem(CHOICES_KEY));
  } catch {
    return defaultScaleChoices;
  }
}
export function saveScaleChoices(choices: ScaleChoices) {
  try {
    localStorage.setItem(CHOICES_KEY, JSON.stringify(choices));
  } catch {
    /* Storage can be disabled: the choices last until the app closes. */
  }
}
