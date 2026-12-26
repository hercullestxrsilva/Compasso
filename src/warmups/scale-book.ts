import type { ScaleMode } from '../domain';
import type { Book, BookPiece } from '../sightreading/book';
import type { Reading } from '../sightreading/model';
import { letterOf, letters, octaveOf, signatureAlter } from '../sightreading/music';
import { isMinor, keyOrder, scaleTitle } from './scales';

/**
 * The scales of Aquecimento, written by the app as a technique book, so that the same desk draws them and checks
 * each note. Up and down in eighth notes, hands in parallel, with the usual fingering of the piano methods.
 */
export const SCALE_BOOK = 'escalas';

export interface ScaleChoices {
  octaves: 1 | 2;
  /** Octaves between the hands. */
  apart: 1 | 2;
  /** Fingers on every note, or only where the hand turns and at the ends. */
  allFingers: boolean;
}
export const defaultScaleChoices: ScaleChoices = { octaves: 2, apart: 1, allFingers: false };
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
/** Number of the scale in the book and in the results, where one octave is not the same exercise as two. */
export const scaleNumber = (id: string, octaves: ScaleChoices['octaves']) => (octaves === 1 ? `${id}-1` : id);
export const scaleOfNumber = (number: string) => scales.find(s => scaleId(s) === number.replace(/-1$/, ''));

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
  step: number;
  alter: number;
  finger: number;
  shown: boolean;
}
/** Semitones that the form adds to a degree (0 = tonic) of the natural scale. */
function raised(mode: ScaleMode, degree: number, up: boolean) {
  if (mode === 'harmonic-minor') return degree === 6 ? 1 : 0;
  return mode === 'melodic-minor' && up && degree >= 5 ? 1 : 0;
}

/** The notes of one hand, up and down, with the fingers to print. */
function notesOf(scale: Scale, hand: 'right' | 'left', from: number, octaves: number, all: boolean): Note[] {
  const { tonic, mode } = scale,
    { up, down = up } = fingersOf(scale, hand),
    key = isMinor(mode) ? `${tonic}m` : tonic,
    size = octaves * 7;
  const run = ([start, octave, top]: Fingering, rising: boolean) =>
    Array.from({ length: size + 1 }, (_, i): Note => {
      const step = from + i;
      return {
        step,
        alter: signatureAlter(key, step) + raised(mode, i % 7, rising),
        finger: Number(i === size ? top : (start[i] ?? octave[i % 7])),
        shown: all,
      };
    });
  const notes = [...run(up, true), ...run(down, false).reverse().slice(1)];
  if (all) return notes;
  // Next to each other the fingers follow the keys; where they do not, the hand turns over the thumb.
  const outwards = hand === 'right' ? 1 : -1;
  notes.forEach((note, i) => {
    const next = notes[i + 1];
    if (i === 0 || i === size || !next) note.shown = true;
    if (next && next.finger - note.finger !== (next.step - note.step) * outwards)
      note.shown = next.shown = true;
  });
  return notes;
}

const signs: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' };
/** One hand in the text of the books: bars of eight eighth notes, and a long one at the end. */
function lineOf(notes: Note[], scale: Scale, octaves: number, clefs: Record<number, string>) {
  const key = isMinor(scale.mode) ? `${scale.tonic}m` : scale.tonic,
    top = octaves * 7;
  const bars: string[] = [];
  let written = new Map<number, number>();
  notes.forEach(({ step, alter, finger, shown }, i) => {
    if (i % 8 === 0) {
      bars.push(clefs[bars.length] ?? '');
      written = new Map();
    }
    // Coming down, the melodic minor cancels what it raised, even where the bar line already did.
    const back = scale.mode === 'melodic-minor' && (i === top + 1 || i === top + 2);
    const sign = back || (written.get(step) ?? signatureAlter(key, step)) !== alter ? signs[alter] : '';
    written.set(step, alter);
    const length = i < notes.length - 1 ? 'e' : octaves === 1 ? 'q' : 'h';
    bars[bars.length - 1] +=
      ` ${letters[letterOf(step)].toLowerCase()}${sign}${octaveOf(step)}${length}${shown ? `/${finger}` : ''}`;
  });
  return bars.join(' |').trim();
}

const signatureLetters = ['f', 'c', 'g', 'd', 'a', 'e', 'b'];
/** Signs beside the clef, in the order they are printed. */
function signature(key: string) {
  const alterOf = (letter: string) =>
    signatureAlter(key, letters.indexOf(letter.toUpperCase() as (typeof letters)[number]));
  const sharps = signatureLetters.filter(letter => alterOf(letter) > 0),
    flats = [...signatureLetters].reverse().filter(letter => alterOf(letter) < 0);
  return [...sharps.map(letter => `${letter}#`), ...flats.map(letter => `${letter}b`)];
}

function pieceOf(scale: Scale, { octaves, apart, allFingers }: ScaleChoices): BookPiece {
  const { tonic, mode } = scale;
  const letter = letters.indexOf(tonic[0] as (typeof letters)[number]);
  // Around the middle of the piano: from G on, the right hand starts under middle C.
  const start = letter + 7 * (letter >= 4 ? 3 : 4);
  const line = (hand: 'right' | 'left', from: number, clefs: Record<number, string> = {}) =>
    lineOf(notesOf(scale, hand, from, octaves, allFingers), scale, octaves, clefs);
  return {
    number: scaleNumber(scaleId(scale), octaves),
    title: scaleTitle(tonic, mode),
    meter: '4/4',
    signature: signature(isMinor(mode) ? `${tonic}m` : tonic),
    right: line('right', start),
    // One octave below the right hand, two octaves go far above the bass staff.
    left: line('left', start - 7 * apart, octaves === 2 && apart === 1 ? { 1: ' @g', 3: ' @f' } : {}),
  };
}

export const scaleBook = (choices: ScaleChoices): Book => ({
  id: SCALE_BOOK,
  title: 'Escalas',
  use: 'warmup',
  pieces: scales.map(scale => pieceOf(scale, choices)),
  createdAt: '',
});

/** When each scale was last played, whatever its extension. */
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
