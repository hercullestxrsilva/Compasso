import type { BookPiece } from '../sightreading/book';
import { letterOf, letters, octaveOf, signatureAlter, type Pitch } from '../sightreading/music';
import { signature } from '../warmups/scale-book';
import { symbolOf, type Chord } from './chords';

/** One figure: the notes, from low to high (none for a rest), and its length as in the books ("q.", "e"). */
export type Figure = readonly [notes: Pitch[], length: string];
export type Bar = Figure[];
/** A page of the section, before it is written for the desk. */
export interface Score {
  meter?: string;
  right: Bar[];
  left: Bar[];
  /** The chords of each bar, evenly spaced; null goes on with the one before. */
  chords: (Chord | null)[][];
}

const signs: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' };
/** A hand in the text of the books: a sign only where the signature or the bar does not have it already. */
function lineOf(bars: Bar[], key: string) {
  return bars
    .map(bar => {
      const written = new Map<number, number>();
      return bar
        .map(([notes, length]) => {
          if (!notes.length) return `r${length}`;
          const names = notes.map(({ step, alter }) => {
            const sign = (written.get(step) ?? signatureAlter(key, step)) === alter ? '' : signs[alter];
            written.set(step, alter);
            return `${letters[letterOf(step)].toLowerCase()}${sign}${octaveOf(step)}`;
          });
          return `${names.length > 1 ? `[${names.join(',')}]` : names[0]}${length}`;
        })
        .join(' ');
    })
    .join(' | ');
}

export const pieceOf = (score: Score, key: string, number: string, title: string): BookPiece => ({
  number,
  title,
  meter: score.meter ?? '4/4',
  signature: signature(key),
  right: lineOf(score.right, key),
  left: lineOf(score.left, key),
  chords: score.chords.map(bar => bar.map(c => (c ? symbolOf(c) : '.')).join(' ')).join(' | '),
});
