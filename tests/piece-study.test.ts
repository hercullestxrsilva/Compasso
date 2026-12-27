import { describe, expect, it } from 'vitest';
import {
  barRange,
  keptFrom,
  nextOf,
  passageEntry,
  passageIn,
  planOf,
  rangeMeasures,
  rangeNumber,
  rangeTitle,
  startingBpm,
  TIMES,
  titleKey,
  WHOLE,
} from '../src/practice/piece-study';
import { exerciseOf } from '../src/sightreading/book';
import { includedPieces } from '../src/sightreading/included';
import type { Reading } from '../src/sightreading/model';

let clock = 0;
const reading = (patch: Partial<Reading>): Reading => ({
  id: `r${++clock}`,
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, clock)).toISOString(),
  book: 'piece:p',
  use: 'piece',
  meter: '4/4',
  bars: 4,
  hands: 'both',
  mode: 'free',
  input: 'midi',
  attempt: 1,
  ...patch,
});
const whole = (perBar: (number | null)[], passages: Reading['passages'], patch: Partial<Reading> = {}) =>
  reading({ piece: WHOLE, score: 70, perBar, passages, playedBpm: 60, ...patch });
const passages = [
  { from: 3, to: 4, why: '2 paradas' },
  { from: 1, to: 1, why: '1 nota errada' },
];
const tries = (piece: string, ...scores: number[]) => scores.map(score => reading({ piece, score }));

describe('bars of a passage', () => {
  it('reads what the student writes', () => {
    expect(barRange('17–24')).toEqual({ from: 17, to: 24 });
    expect(barRange(' c. 5 a 8 ')).toEqual({ from: 5, to: 8 });
    expect(barRange('compassos 5 até 8')).toEqual({ from: 5, to: 8 });
    expect(barRange('7')).toEqual({ from: 7, to: 7 });
    for (const text of ['', 'coda', '8-5', '0-2', '1, 3 e 5', '5-']) expect(barRange(text)).toBeNull();
  });
  it('names it, and reads its own names back', () => {
    expect(rangeTitle({ from: 5, to: 5 })).toBe('Compasso 5');
    expect(rangeTitle({ from: 5, to: 6 })).toBe('Compassos 5 e 6');
    expect(rangeTitle({ from: 5, to: 8 })).toBe('Compassos 5 a 8');
    expect(barRange(rangeMeasures({ from: 5, to: 8 }))).toEqual({ from: 5, to: 8 });
    expect(rangeNumber({ from: 5, to: 8 })).toBe('5-8');
  });
  it('belongs to the piece, or is practised without its notes', () => {
    const { notes } = includedPieces[0];
    expect(passageIn(notes, 'c. 15–16')).toEqual({ from: 15, to: 16 });
    for (const measures of ['15–17', 'coda', '']) expect(passageIn(notes, measures)).toBeNull();
  });
  it('opens as a piece of its own, with the numbers of the whole', () => {
    const exercise = exerciseOf(passageEntry(includedPieces[0].notes, { from: 5, to: 6 }));
    expect(exercise.bars).toBe(2);
    expect(exercise.printed.firstBar).toBe(5);
    expect(exercise.printed.title).toBe('Compassos 5 e 6');
  });
});

describe('titleKey', () => {
  it('sees through what a file name adds to a title', () => {
    const title = titleKey('A Valsa da Chuva', 'Ana Lima');
    for (const same of [
      '7) A-Valsa-da-Chuva',
      '07 - a valsa da chuva',
      'A Valsa da Chuva (Ana Lima)',
      'Ana Lima_A VALSA DA CHUVA',
    ])
      expect(titleKey(same, 'Ana Lima')).toBe(title);
  });
  it('keeps different pieces apart', () => {
    expect(titleKey('Prelúdio em dó# menor')).not.toBe(titleKey('Prelúdio em dó menor'));
    expect(titleKey('Estudo nº 1')).not.toBe(titleKey('Estudo nº 10'));
    expect(titleKey('Valsa da Chuva')).not.toBe(titleKey('A Valsa da Chuva II'));
    // Nothing is left without a name.
    expect(titleKey('Ana Lima', 'Ana Lima')).toBe('ana lima');
    expect(titleKey('12)')).toBe('12');
  });
});

describe('the plan of a piece', () => {
  it('has nothing to say before the piece was played whole', () => {
    expect(planOf(tries('3-4', 95))).toEqual({ passages: [] });
    expect(nextOf(planOf([]), WHOLE)).toBeNull();
  });
  it('comes from the last time, with the result that each passage had then', () => {
    const plan = planOf([whole([90, 90, 40, 60], passages), whole([50, 90, 90, 90], [passages[1]])]);
    expect(plan.passages.map(p => [p.number, p.before])).toEqual([['1', 50]]);
  });
  it('leaves out the results of other notes that the piece had', () => {
    const run = whole([70, 90, 40, 60], passages);
    expect(planOf([run], 4).passages).toHaveLength(2);
    expect(planOf([run], 16)).toEqual({ passages: [] });
  });
  it('a passage is ready after enough good times in a row, and stays ready', () => {
    const run = whole([70, 90, 40, 60], passages);
    const streakOf = (...scores: number[]) => {
      const { streak, ready } = planOf([run, ...tries('3-4', ...scores)]).passages[0];
      return [streak, ready];
    };
    expect(streakOf()).toEqual([0, false]);
    expect(streakOf(95, 92)).toEqual([2, false]);
    expect(streakOf(95, 92, 80, 95)).toEqual([1, false]);
    expect(streakOf(95, 92, 90)).toEqual([TIMES, true]);
    expect(streakOf(95, 92, 90, 60)).toEqual([0, true]);
  });
  it('only counts both hands, and only since the last time the piece was played', () => {
    const early = tries('3-4', 100, 100, 100);
    const run = whole([70, 90, 40, 60], passages);
    const oneHand = [1, 2, 3].map(() => reading({ piece: '3-4', score: 100, hands: 'left' }));
    expect(planOf([...early, run, ...oneHand]).passages[0]).toMatchObject({ streak: 0, ready: false });
  });
  it('goes from passage to passage, then to the whole piece again', () => {
    const run = whole([70, 90, 40, 60], passages);
    const plan = planOf([run]);
    expect(nextOf(plan, WHOLE)).toBe('3-4');
    expect(nextOf(plan, '3-4')).toBe('1');
    expect(nextOf(plan, '1')).toBe('3-4');
    const half = planOf([run, ...tries('3-4', 95, 95, 95)]);
    expect(nextOf(half, WHOLE)).toBe('1');
    const all = planOf([run, ...tries('3-4', 95, 95, 95), ...tries('1', 95, 95, 95)]);
    expect(nextOf(all, '1')).toBe(WHOLE);
  });
  it('keeps the passages that a shorter run did not reach', () => {
    const plan = planOf([whole([70, 90, 40, 60], passages)]);
    expect(keptFrom(plan, [80, 95, null, null])).toEqual([passages[0]]);
    expect(keptFrom(plan, [80, 95, 90, null])).toEqual([]);
  });
  it('starts a passage slower than the piece was played', () => {
    const plan = planOf([whole([70, 90, 40, 60], passages)]);
    expect(startingBpm(plan, '3-4')).toBe(42);
    expect(startingBpm(plan, WHOLE)).toBe(60);
    expect(startingBpm(planOf([]), WHOLE)).toBeUndefined();
  });
});
