import type { ReadingOptions } from './generator';
import { allKeys, levelSpec, meters, MAX_LEVEL, type Meter } from './levels';

export interface ReadingPrefs extends ReadingOptions {
  /**
   * wait: the score waits for the right notes. tempo: count-in and metronome. free: the app follows what is
   * played, only for the pieces of Praticar.
   */
  mode: 'wait' | 'tempo' | 'free';
  /** Who checks the notes: the MIDI piano, the on-screen keyboard or the student. */
  input: 'midi' | 'screen' | 'self';
  /** null follows the level. */
  bpm: number | null;
  /** false = the metronome only counts in. */
  metronome: boolean;
  /** Notes disappear as the beat reaches them. */
  ahead: boolean;
  /** Where the page comes from; with a book, which one and the number of the piece. */
  source: 'generated' | 'book';
  book: string;
  piece: string;
  /** Tempo of a piece, in % of what the book asks for. */
  bookTempo: number;
}
export const defaultPrefs: ReadingPrefs = {
  level: 1,
  hands: 'auto',
  key: 'auto',
  meter: 'auto',
  bars: 0,
  mode: 'wait',
  input: 'midi',
  bpm: null,
  metronome: true,
  ahead: false,
  source: 'generated',
  book: '',
  piece: '',
  bookTempo: 70,
};
export const barChoices = [4, 8, 12] as const;
export const bpmRange = [30, 160] as const;
export const bookTempos = [20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
/** For the pieces with no metronome mark: where they start, and how far they can go. */
export const PLAIN_BPM = 80;
export const plainRange = [20, 240] as const;

/** In 6/8 the pulse is a dotted quarter, which holds more notes: it starts slower. */
export const levelBpm = (level: number, meter: Meter) =>
  Math.round(levelSpec(level).bpm * (meters[meter].beat === 6 ? 0.8 : 1));

/** Reading, the studies of Aquecimento, the pieces of Praticar and Harmonia keep their choices apart. */
export type PrefsKey = 'compasso.reading' | 'compasso.studies' | 'compasso.piece' | 'compasso.harmony';
/** Saved settings; anything unknown falls back to the default, one field at a time. */
export function parsePrefs(raw: string | null, defaults = defaultPrefs): ReadingPrefs {
  let saved: Partial<Record<keyof ReadingPrefs, unknown>> = {};
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (value && typeof value === 'object') saved = value;
  } catch {
    /* Start from the defaults. */
  }
  const one = <K extends keyof ReadingPrefs>(field: K, ok: (value: unknown) => boolean) =>
    (ok(saved[field]) ? saved[field] : defaults[field]) as ReadingPrefs[K];
  const among = (values: readonly unknown[]) => (value: unknown) => values.includes(value);
  const within = (min: number, max: number) => (value: unknown) =>
    Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
  const text = (value: unknown) => typeof value === 'string' && value.length <= 100;
  return {
    level: one('level', within(1, MAX_LEVEL)),
    hands: one('hands', among(['auto', 'right', 'left', 'both'])),
    key: one('key', among(['auto', ...allKeys])),
    meter: one('meter', among(['auto', ...Object.keys(meters)])),
    bars: one('bars', among([0, ...barChoices])),
    // Only where it is the default: a page read at first sight cannot be followed that way.
    mode: one('mode', among(['wait', 'tempo', ...(defaults.mode === 'free' ? ['free'] : [])])),
    input: one('input', among(['midi', 'screen', 'self'])),
    bpm: one('bpm', value => value === null || within(...bpmRange)(value)),
    metronome: one('metronome', among([true, false])),
    ahead: one('ahead', among([true, false])),
    source: one('source', among(['generated', 'book'])),
    book: one('book', text),
    piece: one('piece', text),
    bookTempo: one('bookTempo', among(bookTempos)),
  };
}
export function loadPrefs(key: PrefsKey, defaults?: ReadingPrefs) {
  try {
    return parsePrefs(localStorage.getItem(key), defaults);
  } catch {
    return parsePrefs(null, defaults);
  }
}
/** What was chosen before or, the first time, what suits this browser. */
export function startPrefs(key: PrefsKey) {
  // Where the browser has no MIDI (iPad), the acoustic piano is the usual companion.
  const midi = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  return loadPrefs(key, {
    ...defaultPrefs,
    input: midi ? 'midi' : 'self',
    mode: key === 'compasso.piece' ? 'free' : 'wait',
  });
}
export function savePrefs(key: PrefsKey, prefs: ReadingPrefs) {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    /* Storage can be disabled: the choices last until the app closes. */
  }
}
