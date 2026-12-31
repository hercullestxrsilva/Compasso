import { readingScore, SURE, type Reading } from '../sightreading/model';

/** Days until an exercise comes back, after one, two, three… good days in a row. */
export const SPACING = [1, 3, 7, 14, 30, 60] as const;
const DAY = 24 * 60 * 60 * 1000;

export interface Due {
  /** "graus.G": the exercise and its key. */
  piece: string;
  /** Whole days since it should have come back. */
  late: number;
}
/**
 * Spaced review, worked out from the results that are already kept: every good day in a row pushes the next one
 * further, and a weak result brings it back tomorrow. Several rounds on the same day count as one, the last.
 */
export function dueReviews(
  readings: readonly Pick<Reading, 'book' | 'piece' | 'createdAt' | 'score' | 'rating'>[],
  book: string,
  now = Date.now(),
): Due[] {
  const days = new Map<string, Map<string, { at: number; sure: boolean }>>();
  for (const reading of readings) {
    const score = readingScore(reading as Reading),
      at = Date.parse(reading.createdAt);
    if (reading.book !== book || !reading.piece || score === undefined || Number.isNaN(at)) continue;
    const mine = days.get(reading.piece) ?? new Map<string, { at: number; sure: boolean }>();
    const day = new Date(at).toDateString(),
      before = mine.get(day);
    if (!before || at >= before.at) mine.set(day, { at, sure: score >= SURE });
    days.set(reading.piece, mine);
  }
  const due: Due[] = [];
  for (const [piece, mine] of days) {
    const list = [...mine.values()].sort((a, b) => b.at - a.at);
    const weak = list.findIndex(d => !d.sure),
      streak = weak < 0 ? list.length : weak;
    const wait = SPACING[Math.min(Math.max(streak, 1), SPACING.length) - 1];
    // Counted by the calendar: practised in the evening, it is due the next morning.
    const last = new Date(list[0].at);
    const at = new Date(last.getFullYear(), last.getMonth(), last.getDate() + wait).getTime();
    if (at <= now) due.push({ piece, late: Math.floor((now - at) / DAY) });
  }
  return due.sort((a, b) => b.late - a.late || a.piece.localeCompare(b.piece));
}
