import { db } from '../db';
import { now, searchKey, uid, type Piece, type Segment } from '../domain';
import { exerciseOf, type Book, type BookPiece } from '../sightreading/book';
import { scoreIn, type Passage } from '../sightreading/diagnosis';
import { readingScore, SURE, type Reading } from '../sightreading/model';

/**
 * A piece of the repertoire whose notes the app knows, studied in Praticar: played whole, to find the hardest
 * bars, and then in passages, one at a time. To the desk that checks the notes (SightReading) it is a book whose
 * first piece is the whole and the others are the passages.
 */
export const WHOLE = 'inteira';
/** A passage is ready after so many times in a row with `SURE` or more. */
export const TIMES = 3;
/** A passage starts at this part of the tempo in which the whole piece was played. */
const SLOWER = 0.7;

export const pieceBookId = (pieceId: string) => `piece:${pieceId}`;
type Range = Pick<Passage, 'from' | 'to'>;
export const rangeNumber = ({ from, to }: Range) => (from === to ? `${from}` : `${from}-${to}`);
/** "5–6", as the student writes in a passage. */
export const rangeMeasures = ({ from, to }: Range) => (from === to ? `${from}` : `${from}–${to}`);
export const rangeTitle = ({ from, to }: Range) =>
  from === to
    ? `Compasso ${from}`
    : to === from + 1
      ? `Compassos ${from} e ${to}`
      : `Compassos ${from} a ${to}`;
/** The bars written in a passage: "5", "5–8", "c. 5 a 8". Null when they are something else ("coda"). */
export function barRange(measures: string): Range | null {
  const found = /^\s*(?:c(?:omp(?:assos?)?)?\.?\s*)?(\d{1,4})(?:\s*(?:[-–—]|a|até)\s*(\d{1,4}))?\s*$/i.exec(
    measures,
  );
  if (!found) return null;
  const from = Number(found[1]),
    to = Number(found[2] ?? from);
  return from >= 1 && from <= to ? { from, to } : null;
}

export interface PassagePlan extends Passage {
  number: string;
  /** How it went in the last time the whole piece was played. */
  before: number | null;
  /** Times in a row, since then, with `SURE` or more and both hands; up to `TIMES`. */
  streak: number;
  ready: boolean;
}
export interface PiecePlan {
  /** The last time the whole piece was played and passages were set apart. */
  run?: Reading;
  /** From the hardest one. */
  passages: PassagePlan[];
}
/** Where the study of a piece of so many bars is, from its results in any order. */
export function planOf(readings: Reading[], bars?: number): PiecePlan {
  const sorted = [...readings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const run = sorted.find(r => r.piece === WHOLE && r.passages && (bars === undefined || r.bars === bars));
  if (!run) return { passages: [] };
  const passages = run.passages!.map(({ from, to, why }): PassagePlan => {
    const number = rangeNumber({ from, to });
    const since = sorted.filter(r => r.piece === number && r.createdAt > run.createdAt && r.hands === 'both');
    const slip = since.findIndex(r => (readingScore(r) ?? 0) < SURE);
    const streak = Math.min(TIMES, slip < 0 ? since.length : slip);
    // Once ready it stays ready: a slip on the fourth time is not a reason to start over.
    const ready = since.some(
      (_, i) =>
        i + TIMES <= since.length && since.slice(i, i + TIMES).every(r => (readingScore(r) ?? 0) >= SURE),
    );
    return {
      from,
      to,
      why,
      number,
      before: run.perBar ? scoreIn(run.perBar, { from, to }) : null,
      streak,
      ready,
    };
  });
  return { run, passages };
}
/** The next one to practise after `number`: the passages that are not ready in turn, then the whole piece. */
export function nextOf({ passages }: PiecePlan, number: string): string | null {
  const at = passages.findIndex(p => p.number === number);
  const turn = [...passages.slice(at + 1), ...passages.slice(0, Math.max(0, at))];
  return turn.find(p => !p.ready)?.number ?? (number === WHOLE ? null : WHOLE);
}
/** Passages of the time before that this one, which stopped early, says nothing about. */
export const keptFrom = (before: PiecePlan, perBar: readonly (number | null)[]): Passage[] =>
  before.passages
    .filter(p => !p.ready && scoreIn(perBar, p) === null)
    .map(({ from, to, why }) => ({ from, to, why }));

/** The tempo to start from: a little slower than the piece was played, for a passage. */
export function startingBpm({ run }: PiecePlan, number: string) {
  const played = run?.playedBpm ?? run?.bpm;
  if (!played) return undefined;
  return Math.min(240, Math.max(20, Math.round(number === WHOLE ? played : SLOWER * played)));
}

/** The whole piece, as the desk opens it. */
export const wholeEntry = (notes: BookPiece, title: string): BookPiece => ({
  ...notes,
  number: WHOLE,
  title,
});
export const passageEntry = (notes: BookPiece, range: Range): BookPiece => ({
  ...notes,
  number: rangeNumber(range),
  title: rangeTitle(range),
  bars: [range.from, range.to],
});
/** The bars of a trecho, when the piece has them; null when it must be practised without its notes. */
export function passageIn(notes: BookPiece, measures: string): Range | null {
  const range = barRange(measures);
  try {
    return range && exerciseOf(passageEntry(notes, range)) && range;
  } catch {
    return null;
  }
}
export const pieceBook = (piece: Pick<Piece, 'id' | 'title' | 'composer'>, pieces: BookPiece[]): Book => ({
  id: pieceBookId(piece.id),
  title: piece.title,
  composer: piece.composer,
  pieces,
  createdAt: '',
});

/** The passage as a trecho of the piece, so that it has reviews, routines and a history: a known one, or new. */
export async function ensureSegment(
  pieceId: string,
  range: Range,
  { why = '', bpm = 60, scoreId = '' }: { why?: string; bpm?: number; scoreId?: string } = {},
): Promise<string> {
  return db.transaction('rw', db.segments, async () => {
    const mine = await db.segments.where('pieceId').equals(pieceId).toArray();
    const known = mine.find(s => {
      const bars = barRange(s.measures);
      return bars && bars.from === range.from && bars.to === range.to;
    });
    if (known) return known.id;
    const segment: Segment = {
      id: uid(),
      pieceId,
      scoreId,
      title: rangeTitle(range),
      measures: rangeMeasures(range),
      goal: why && `Na peça inteira: ${why}.`,
      difficulty: 'Coordenação',
      hand: 'both',
      regions: [],
      bpm: Math.min(300, Math.max(20, bpm)),
      reviewDate: '',
      createdAt: now(),
    };
    await db.segments.add(segment);
    return segment.id;
  });
}

const words = (text: string) =>
  searchKey(text)
    .replace(/[^\p{L}\p{N}#♯♭]+/gu, ' ')
    .trim();
/** A title without what the name of a file adds to it: "7) Valsa-da-Chuva - Ana Lima" is "valsa da chuva". */
export function titleKey(title: string, composer = '') {
  const plain = words(title.replace(/^\s*\d+\s*[-).–_]+/, '')),
    by = words(composer);
  return (by && ` ${plain} `.replace(` ${by} `, ' ').trim()) || plain || words(title);
}

/** Gives a piece of the repertoire its notes. */
export const giveNotes = (pieceId: string, notes: BookPiece) =>
  db.pieces.update(pieceId, { notes, updatedAt: now() });
/** Puts a piece with its notes in the repertoire. */
export async function addWithNotes(title: string, composer: string, notes: BookPiece) {
  const at = now();
  const piece: Piece = {
    id: uid(),
    title,
    composer,
    status: 'studying',
    tags: '',
    createdAt: at,
    updatedAt: at,
    notes,
  };
  await db.pieces.add(piece);
  return piece.id;
}
