import { z } from 'zod';
import { MAX_LEVEL } from './levels';

const count = z.number().int().nonnegative().max(100000);
/** One finished exercise. Loose, as the other backup rows: fields added later survive a round trip. */
export const readingSchema = z.looseObject({
  id: z.string().min(1).max(100),
  /** The practice session that holds its time. */
  sessionId: z.string().max(100).optional(),
  createdAt: z.string().max(50),
  /** Level and key of a generated exercise. */
  level: z.number().int().min(1).max(MAX_LEVEL).optional(),
  key: z.string().max(4).optional(),
  /** Or the book, the number and the title of the piece that was read. */
  book: z.string().min(1).max(100).optional(),
  piece: z.string().min(1).max(20).optional(),
  title: z.string().max(200).optional(),
  /**
   * A study played in Aquecimento, a piece of the repertoire in Praticar or an exercise of Harmonia: not reading
   * at first sight. The questions of Harmonia count as bars.
   */
  use: z.enum(['warmup', 'piece', 'harmony']).optional(),
  meter: z.string().max(5),
  bars: z.number().int().min(1).max(1000),
  hands: z.enum(['left', 'right', 'both']),
  mode: z.enum(['wait', 'tempo', 'free']),
  input: z.enum(['midi', 'screen', 'self']),
  bpm: z.number().min(20).max(300).optional(),
  /** 1 = at first sight; repetitions of the same exercise count from 2. */
  attempt: z.number().int().min(1),
  seconds: z.number().nonnegative(),
  /** 0–100, when the app checked the notes. */
  score: z.number().min(0).max(100).optional(),
  /** The student's own evaluation, when it did not. */
  rating: z.enum(['difficult', 'improving', 'comfortable']).optional(),
  total: count.optional(),
  right: count.optional(),
  fixed: count.optional(),
  early: count.optional(),
  late: count.optional(),
  missed: count.optional(),
  extra: count.optional(),
  /** Tempo that was played, in the figure of the piece, and how even it was (see timing.ts). */
  playedBpm: z.number().min(1).max(2000).optional(),
  variation: z.number().min(0).max(1000).optional(),
  pauses: count.optional(),
  /** A whole piece in Praticar: how each bar went (null when it was not played) and what to practise by itself. */
  perBar: z.array(z.number().min(0).max(100).nullable()).max(5000).optional(),
  passages: z
    .array(
      z.object({
        from: z.number().int().min(0).max(5000),
        to: z.number().int().min(0).max(5000),
        why: z.string().max(300),
      }),
    )
    .max(100)
    .optional(),
});
type Loose = z.infer<typeof readingSchema>;
/** The fields above, without the open index of a loose row. */
export type Reading = { [K in keyof Loose as string extends K ? never : K]: Loose[K] };

/** A self-evaluation on the same scale, so it also guides the level. */
const ratingScore = { difficult: 50, improving: 75, comfortable: 95 } as const;
export const readingScore = (r: Reading) => r.score ?? (r.rating ? ratingScore[r.rating] : undefined);

export interface PieceProgress {
  times: number;
  /** Result of the reading at first sight, and the best one since. */
  first?: number;
  best?: number;
  /** When it was last played. */
  lastAt: string;
  /** Fastest tempo of the metronome with `SURE` or more, both hands together. */
  sureBpm?: number;
  /** Tempo of the last time with the metronome: where to go on when the book gives no number. */
  lastBpm?: number;
}
/** From this result on, a tempo is under the fingers. */
export const SURE = 90;
/** What the student did with each piece of a book, by its number. Readings in any order. */
export function bookProgress(readings: Reading[], book: string) {
  const pieces = new Map<string, PieceProgress>();
  const timed = new Map<string, string>();
  for (const reading of readings) {
    if (reading.book !== book || !reading.piece) continue;
    const piece = pieces.get(reading.piece) ?? { times: 0, lastAt: reading.createdAt },
      score = readingScore(reading);
    piece.times++;
    if (reading.bpm && reading.createdAt >= (timed.get(reading.piece) ?? '')) {
      piece.lastBpm = reading.bpm;
      timed.set(reading.piece, reading.createdAt);
    }
    if (reading.createdAt > piece.lastAt) piece.lastAt = reading.createdAt;
    if (score !== undefined) {
      piece.best = Math.max(piece.best ?? 0, score);
      if (reading.attempt === 1) piece.first = score;
      if (reading.bpm && score >= SURE && reading.hands === 'both')
        piece.sureBpm = Math.max(piece.sureBpm ?? 0, reading.bpm);
    }
    pieces.set(reading.piece, piece);
  }
  return pieces;
}

export type MeasuredReading = Reading & { playedBpm: number; variation: number };
/** The times a piece was played with a tempo that the app could measure, newest first. */
export const measuredOf = (readings: Reading[], piece: string) =>
  readings
    .filter(
      (r): r is MeasuredReading =>
        r.piece === piece && r.playedBpm !== undefined && r.variation !== undefined,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const ADVICE_AFTER = 3;
/**
 * Whether to change level, from the last three exercises of this level read at first sight (newest first).
 * Repeating an exercise trains, but says nothing about reading.
 */
export function levelAdvice(readings: Reading[], level: number): 'up' | 'down' | null {
  const scores = readings
    .filter(r => r.level === level && r.attempt === 1)
    .map(readingScore)
    .filter(score => score !== undefined)
    .slice(0, ADVICE_AFTER);
  if (scores.length < ADVICE_AFTER) return null;
  const mean = scores.reduce((sum, n) => sum + n, 0) / scores.length;
  if (level < MAX_LEVEL && mean >= 90 && Math.min(...scores) >= 80) return 'up';
  return level > 1 && mean <= 55 ? 'down' : null;
}

/** Mean of the last ten exercises of a level read at first sight, or null. */
export function recentMean(readings: Reading[], level: number) {
  const scores = readings
    .filter(r => r.level === level && r.attempt === 1)
    .map(readingScore)
    .filter(score => score !== undefined)
    .slice(0, 10);
  return scores.length ? Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null;
}
