import { z } from 'zod';
import { MAX_LEVEL } from './levels';

const count = z.number().int().nonnegative().max(100000);
/** One finished exercise. Loose, as the other backup rows: fields added later survive a round trip. */
export const readingSchema = z.looseObject({
  id: z.string().min(1).max(100),
  /** The practice session that holds its time. */
  sessionId: z.string().max(100).optional(),
  createdAt: z.string().max(50),
  level: z.number().int().min(1).max(MAX_LEVEL),
  key: z.string().max(4),
  meter: z.string().max(5),
  bars: z.number().int().min(1).max(64),
  hands: z.enum(['left', 'right', 'both']),
  mode: z.enum(['wait', 'tempo']),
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
});
type Loose = z.infer<typeof readingSchema>;
/** The fields above, without the open index of a loose row. */
export type Reading = { [K in keyof Loose as string extends K ? never : K]: Loose[K] };

/** A self-evaluation on the same scale, so it also guides the level. */
const ratingScore = { difficult: 50, improving: 75, comfortable: 95 } as const;
export const readingScore = (r: Reading) => r.score ?? (r.rating ? ratingScore[r.rating] : undefined);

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
