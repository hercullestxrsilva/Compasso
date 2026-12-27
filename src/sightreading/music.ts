import { keySignature, tonicName } from '../warmups/scales';

/**
 * Pitches are written as the staff shows them: `step` counts white keys (octave × 7 + letter, C = 0, so C4 is
 * 28) and `alter` is the semitones added by the key signature or an accidental.
 */
export interface Pitch {
  step: number;
  alter: number;
  /** Printed with its sign, even where the staff did not need it (only in the pieces of a book). */
  sign?: boolean;
  /** Tied to the figure before while other notes of its chord are played (only in the pieces of a book). */
  held?: boolean;
}
export const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const semitones = [0, 2, 4, 5, 7, 9, 11];
const sharpOrder = [3, 0, 4, 1, 5, 2, 6];

export const letterOf = (step: number) => ((step % 7) + 7) % 7;
export const octaveOf = (step: number) => Math.floor(step / 7);
export const midiOf = ({ step, alter }: Pitch) =>
  12 * (octaveOf(step) + 1) + semitones[letterOf(step)] + alter;
export const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);

/** Keys by their chord name: "C", "Bb", "F#m". */
export const isMinorKey = (key: string) => key.endsWith('m');
export const tonicOf = (key: string) => (isMinorKey(key) ? key.slice(0, -1) : key);
export const tonicLetterIndex = (key: string) => letters.indexOf(key[0] as (typeof letters)[number]);
/** Positive = sharps, negative = flats. */
export const signatureOf = (key: string) =>
  keySignature(tonicOf(key), isMinorKey(key) ? 'natural-minor' : 'major') ?? 0;
/** "Sol maior", "Fá♯ menor". */
export const keyName = (key: string) => `${tonicName(tonicOf(key))} ${isMinorKey(key) ? 'menor' : 'maior'}`;

/** What the key signature does to a letter: 1 (sharp), -1 (flat) or 0. */
export function signatureAlter(key: string, step: number) {
  const count = signatureOf(key),
    at = sharpOrder.indexOf(letterOf(step));
  if (count > 0) return at < count ? 1 : 0;
  return 6 - at < -count ? -1 : 0;
}

const signs: Record<number, string> = { [-2]: '♭♭', [-1]: '♭', 0: '', 1: '♯', 2: '♯♯' };
/** "Fá♯", as the note is written. */
export const pitchName = ({ step, alter }: Pitch) =>
  tonicName(letters[letterOf(step)]) + (signs[alter] ?? '');
/** "B♭m7(♭5)" from "Bbm7(b5)": in a chord symbol, a small b is always a flat. */
export const chordText = (symbol: string) => symbol.replace(/#/g, '♯').replace(/b/g, '♭');
const keyNames = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Si♭', 'Si'];
/** The usual name of a piano key, without an octave: "Fá♯". */
export const midiName = (midi: number) => keyNames[((midi % 12) + 12) % 12];
/** "Dó 4" (middle C), for the keys of the on-screen keyboard. */
export const midiLabel = (midi: number) => `${midiName(midi)} ${Math.floor(midi / 12) - 1}`;
