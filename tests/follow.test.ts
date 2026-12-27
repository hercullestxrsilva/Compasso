import { describe, expect, it } from 'vitest';
import { exerciseOf, type BookPiece } from '../src/sightreading/book';
import { FIRM, passagesOf, reportOf, scoreIn } from '../src/sightreading/diagnosis';
import { FollowJudge } from '../src/sightreading/follow';
import { randomFrom, targetsOf, type Exercise, type Target } from '../src/sightreading/generator';
import { includedPieces } from '../src/sightreading/included';
import { resultOf } from '../src/sightreading/judge';
import { barFinder, barNumbers, excerptOf } from '../src/sightreading/page';
import { timingOf } from '../src/sightreading/timing';

const prelude = exerciseOf(includedPieces[0].notes);
/** Seconds of a sixteenth at 72 BPM. */
const SIXTEENTH = 60 / 72 / 4;
interface Key {
  midi: number;
  at: number;
}
/** What a piano sends when someone plays these bars, a little uneven as people are. */
function perform(
  exercise: Exercise,
  {
    from = 1,
    to = Infinity,
    start = 1,
    slower = () => 1,
    change = target => [target.midi],
    seed = 1,
  }: {
    from?: number;
    to?: number;
    start?: number;
    /** How many times slower a bar goes. */
    slower?: (bar: number) => number;
    /** The keys played instead of a note. */
    change?: (target: Target, bar: number, index: number) => number[];
    seed?: number;
  } = {},
): Key[] {
  const random = randomFrom(seed),
    barOf = barFinder(exercise);
  const keys: Key[] = [];
  let now = start,
    before: number | null = null,
    index = 0,
    bar = 0;
  for (const target of targetsOf(exercise)) {
    const inBar = barOf(target.tick);
    if (inBar < from || inBar > to) continue;
    if (inBar !== bar) index = 0;
    bar = inBar;
    if (before !== null) now += (target.tick - before) * SIXTEENTH * slower(bar);
    before = target.tick;
    const lag = random() * 0.03;
    change(target, bar, index++).forEach((midi, i) => keys.push({ midi, at: now + lag + i * 0.09 }));
  }
  return keys.sort((a, b) => a.at - b.at);
}
function judged(exercise: Exercise, keys: Key[]) {
  const judge = new FollowJudge(exercise);
  for (const { midi, at } of keys) judge.press(midi, at);
  return { judge, ok: judge.finish(), done: judge.done };
}
const countOf = (judge: FollowJudge, status: string) =>
  [...judge.statuses.values()].filter(s => s === status).length;

describe('the score of a bar', () => {
  it('two mistakes count, however many notes there are around them', () => {
    // Bar 14 has seventeen notes, sixteen of them in the right hand.
    const wrong = (n: number) =>
      judged(
        prelude,
        perform(prelude, { change: (t, bar, i) => [t.midi + (bar === 14 && i > 1 && i <= 1 + n ? 2 : 0)] }),
      );
    const barOf14 = (n: number) => reportOf(prelude, wrong(n).judge)[13].score!;
    expect(barOf14(0)).toBe(100);
    expect(barOf14(1)).toBeGreaterThanOrEqual(FIRM);
    expect(barOf14(2)).toBeLessThan(FIRM);
  });
});

describe('Bach, BWV 939', () => {
  it('has the notes of the edition', () => {
    expect(barNumbers(prelude)).toHaveLength(16);
    const targets = targetsOf(prelude);
    const at = (bar: number, hand: string) =>
      targets.filter(t => Math.floor(t.tick / 16) === bar - 1 && t.hand === hand).map(t => t.midi);
    // As in the MIDI file of the same edition; what is tied is not played again.
    expect(at(1, 'right')).toEqual([60, 64, 67, 64, 60, 70, 67]);
    expect(at(1, 'left')).toEqual([36, 48]);
    expect(at(2, 'left')).toEqual([]);
    expect(at(6, 'right')).toEqual([67, 71, 74, 67, 71, 74, 67, 71, 71, 76]);
    expect(at(8, 'right')).toEqual([62, 66, 69, 66, 62, 72, 69]);
    expect(at(9, 'left')).toEqual([55, 43, 55, 43]);
    expect(at(11, 'right')).toEqual([78, 69, 72, 78, 72, 69, 81, 78]);
    expect(at(13, 'left')).toEqual([52, 48, 52, 55, 52, 48, 60, 52]);
    expect(at(14, 'right')).toEqual([81, 79, 77, 76, 74, 72, 71, 69, 71, 67, 69, 71, 72, 74, 76, 77]);
    expect(at(15, 'left')).toEqual([50, 52, 48, 55, 43]);
    expect(at(16, 'right')).toEqual([64, 72]);
    expect(targets).toHaveLength(179);
  });
  it('gives any of its bars as an exercise', () => {
    const passage = excerptOf(prelude, 8, 9)!;
    expect(barNumbers(passage)).toEqual([8, 9]);
    // The chord held from bar 7 is played at the start of the passage.
    expect(
      targetsOf(passage)
        .filter(t => t.tick === 0)
        .map(t => t.midi),
    ).toEqual([54, 64, 69, 72]);
    expect(excerptOf(prelude, 16, 17)).toBeNull();
    expect(exerciseOf({ ...includedPieces[0].notes, bars: [14, 15] }).bars).toBe(2);
    expect(() => exerciseOf({ ...includedPieces[0].notes, bars: [14, 20] })).toThrow('compassos 14 a 20');
  });
});

describe('FollowJudge', () => {
  it('finds nothing wrong in a piece played well, with ornaments or without', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { judge, ok, done } = judged(prelude, perform(prelude, { seed }));
      expect(ok && done).toBe(true);
      expect(resultOf(judge)).toMatchObject({ score: 100, extra: 0 });
      expect(passagesOf(reportOf(prelude, judge))).toEqual([]);
      expect(Math.abs(timingOf(prelude, judge, 4)!.bpm - 72)).toBeLessThanOrEqual(2);
    }
    // The mordents of bars 9 to 11: G, F sharp, G.
    const bitten = perform(prelude, {
      change: ({ midi, hand }, bar) =>
        bar >= 9 && bar <= 11 && hand === 'left' && midi === 55 ? [55, 54, 55] : [midi],
    });
    expect(resultOf(judged(prelude, bitten).judge)).toMatchObject({ score: 100, extra: 0 });
  });

  it('tells a wrong note from one left out and one corrected', () => {
    // Bar 13, right hand: the third note is another one, the fifth is missing, the seventh comes after a try.
    let n = 0;
    const keys = perform(prelude, {
      change: ({ midi, hand }, bar) => {
        if (bar !== 13 || hand !== 'right') return [midi];
        n++;
        return n === 3 ? [midi + 2] : n === 5 ? [] : n === 7 ? [midi - 2, midi] : [midi];
      },
    });
    const { judge } = judged(prelude, keys);
    expect(countOf(judge, 'missed')).toBe(2);
    expect(countOf(judge, 'fixed')).toBeGreaterThanOrEqual(1);
    expect(judge.extras.map(e => e.midi)).toEqual([81, 80]);
    const reports = reportOf(prelude, judge);
    expect(reports.filter(r => (r.score ?? 100) < 85).map(r => r.bar)).toEqual([13]);
    const [passage, ...others] = passagesOf(reports);
    expect(passage).toMatchObject({ from: 13, to: 14 });
    expect(passage.why).toContain('1 nota não tocada, 2 notas erradas');
    expect(others).toEqual([]);
  });

  it('follows the student who stops, goes back and plays some bars again', () => {
    const first = perform(prelude, { to: 6 });
    const again = perform(prelude, { from: 5, start: first.at(-1)!.at + 3 });
    const { judge, ok, done } = judged(prelude, [...first, ...again]);
    expect(ok && done).toBe(true);
    expect(countOf(judge, 'missed')).toBe(0);
    expect(judge.extras).toEqual([]);
    expect(judge.returns).toHaveLength(1);
    const reports = reportOf(prelude, judge);
    // The difficulty is where they could not go on.
    expect(reports[6].stops).toBe(1);
    expect(passagesOf(reports)[0]).toMatchObject({ from: 7, why: expect.stringContaining('1 parada') });
  });

  it('judges only what was played', () => {
    const part = judged(prelude, perform(prelude, { to: 9 }));
    expect(part.done).toBe(false);
    expect(part.ok).toBe(true);
    expect(resultOf(part.judge).score).toBe(100);
    const reports = reportOf(prelude, part.judge);
    expect(reports.map(r => r.score !== null)).toEqual(Array.from({ length: 16 }, (_, i) => i < 9));
    // From the middle to the end.
    const late = judged(prelude, perform(prelude, { from: 9 }));
    expect(late.done).toBe(true);
    expect(resultOf(late.judge).score).toBe(100);
    expect(reportOf(prelude, late.judge)[0].score).toBeNull();
  });

  it('refuses what is not this piece', () => {
    const random = randomFrom(5);
    const noise = Array.from({ length: 80 }, (_, i) => ({
      midi: 85 + Math.floor(random() * 15),
      at: i * 0.2,
    }));
    expect(judged(prelude, noise).ok).toBe(false);
    expect(judged(prelude, []).ok).toBe(false);
    expect(judged(prelude, [{ midi: 60, at: 0 }]).ok).toBe(false);
  });

  it('keeps chords and keys that repeat apart', () => {
    const piece: BookPiece = {
      number: '1',
      title: 'Acordes repetidos',
      meter: '4/4',
      right:
        '[c4,e4,g4] [c4,e4,g4] [c4,e4,g4] [c4,f4,a4] | [c4,f4,a4] [c4,f4,a4] [c4,e4,g4]h | c4e c4e c4e c4e d4e d4e d4 | c4w',
      left: 'c3w | f3h c3h | c3h g2h | c3w',
    };
    const exercise = exerciseOf(piece);
    for (let seed = 1; seed <= 10; seed++) {
      const { judge, done } = judged(exercise, perform(exercise, { seed }));
      expect(done).toBe(true);
      expect(resultOf(judge)).toMatchObject({ score: 100, extra: 0 });
    }
    // The middle note of the third chord is missing.
    const keys = perform(exercise, { change: ({ midi, tick }) => (tick === 8 && midi === 64 ? [] : [midi]) });
    const { judge } = judged(exercise, keys);
    expect(countOf(judge, 'missed')).toBe(1);
    expect(reportOf(exercise, judge)[0].missed).toBe(1);
  });

  it('finds the bars where the mistakes are, whatever they are', () => {
    let found = 0,
      wanted = 0,
      wrong = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const random = randomFrom(seed * 7);
      const hard = new Set([1 + Math.floor(random() * 15), 1 + Math.floor(random() * 15)]);
      const keys = perform(prelude, {
        seed,
        change: ({ midi }, bar) => {
          if (!hard.has(bar) || random() > 0.4) return [midi];
          const kind = random();
          const other = midi + [-2, -1, 1, 2][Math.floor(random() * 4)];
          return kind < 0.4 ? [other] : kind < 0.7 ? [] : [other, midi];
        },
      });
      const reports = reportOf(prelude, judged(prelude, keys).judge);
      for (const { bar, score } of reports)
        if (hard.has(bar)) {
          wanted++;
          if (score !== null && score < 85) found++;
        } else if (score !== null && score < 85) wrong++;
    }
    // A bar with few notes may come out right by chance; no firm bar is blamed for its neighbour more than rarely.
    expect(found / wanted).toBeGreaterThan(0.85);
    expect(wrong).toBeLessThanOrEqual(12);
  });

  it('keeps up with a long piece', () => {
    const long: BookPiece = {
      ...includedPieces[0].notes,
      right: Array.from({ length: 12 }, () => includedPieces[0].notes.right).join(' | '),
      left: Array.from({ length: 12 }, () => includedPieces[0].notes.left).join(' | '),
    };
    const exercise = exerciseOf(long);
    const keys = perform(exercise);
    const start = performance.now();
    const { judge, done } = judged(exercise, keys);
    expect(done).toBe(true);
    expect(resultOf(judge).score).toBe(100);
    // Each key has to be ready long before the next one.
    expect((performance.now() - start) / keys.length).toBeLessThan(3);
  });
});

describe('the repeats of the page', () => {
  /** Eleven bars: 2 to 5 are repeated, with 5 for the first time and 6 for the second, and so are 8 to 10. */
  const piece = exerciseOf({
    number: '1',
    title: 'Peça com repetições',
    meter: '4/4',
    right:
      'c4 d4 e4 g4 |: c5 b4 a4 g4 | f4 a4 g4 e4 | d4 f4 e4 c4 |1 d4 e4 f4 b4 :|2 c4 g4 c5 r | a4 c5 b4 g4 |: e4e f4e g4 c5 a4 | d4e e4e f4 b4 g4 | c4 e4 a4 d5 :| e5 d5 c5h',
    left: 'c3h g2h |: a2h e3h | f2h c3h | g2h a2h |1 b2h g2h :|2 c3h e3h | f3h g3h |: c3h f3h | b2h g2h | a2h f2h :| g2h c3h',
  });
  const WITH = [1, 2, 3, 4, 5, 2, 3, 4, 6, 7, 8, 9, 10, 8, 9, 10, 11],
    WITHOUT = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11];
  /** Bars in the order they are played. `turn` counts the times of each one, from 1. */
  const play = (
    order: number[],
    change: (t: Target, bar: number, turn: number) => number[] = t => [t.midi],
  ) => {
    const targets = targetsOf(piece),
      times = new Map<number, number>(),
      random = randomFrom(3);
    return order
      .flatMap((bar, place) => {
        const turn = (times.get(bar) ?? 0) + 1;
        times.set(bar, turn);
        return targets
          .filter(t => Math.floor(t.tick / 16) === bar - 1)
          .flatMap(t =>
            change(t, bar, turn).map((midi, i) => ({
              midi,
              at: 1 + (16 * place + (t.tick % 16)) * SIXTEENTH + random() * 0.03 + i * 0.09,
            })),
          );
      })
      .sort((a, b) => a.at - b.at);
  };
  const scoresOf = (judge: FollowJudge) => reportOf(piece, judge).map(r => r.score);

  it('are neither stops nor mistakes', () => {
    const { judge, ok, done } = judged(piece, play(WITH));
    expect(ok && done).toBe(true);
    expect(judge.returns).toEqual([]);
    expect(resultOf(judge)).toMatchObject({ score: 100, extra: 0 });
    expect(judge.targets).toHaveLength(targetsOf(piece).length);
    expect(scoresOf(judge)).toEqual(Array(11).fill(100));
    expect(passagesOf(reportOf(piece, judge))).toEqual([]);
    // The time of the second pass is not a stop before the bar that follows it.
    expect(timingOf(piece, judge, 4)).toMatchObject({ pauses: 0, remark: '' });
    expect(Math.abs(timingOf(piece, judge, 4)!.bpm - 72)).toBeLessThanOrEqual(2);
  });
  it('may be left out, and the first ending with them', () => {
    const { judge, done } = judged(piece, play(WITHOUT));
    expect(done).toBe(true);
    expect(resultOf(judge)).toMatchObject({ score: 100, extra: 0 });
    // Bar 5 was not to be played: it has no score, and not a bad one.
    expect(scoresOf(judge)).toEqual([100, 100, 100, 100, null, 100, 100, 100, 100, 100, 100]);
    expect(timingOf(piece, judge, 4)).toMatchObject({ pauses: 0 });
    // Straight on, with both endings one after the other, as the metronome plays them.
    const straight = judged(piece, play([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]));
    expect(scoresOf(straight.judge)).toEqual(Array(11).fill(100));
    expect(straight.judge.returns).toEqual([]);
  });
  it('ask for the notes both times', () => {
    const at = (bar: number, turn: number, keys: (midi: number) => number[]) =>
      judged(
        piece,
        play(WITH, (t, b, n) =>
          b === bar && n === turn && t.hand === 'right' && t.tick % 16 >= 8 ? keys(t.midi) : [t.midi],
        ),
      ).judge;
    for (const bar of [3, 9])
      for (const turn of [1, 2]) {
        const missing = at(bar, turn, () => []);
        expect(countOf(missing, 'fixed')).toBe(2);
        expect(countOf(missing, 'missed')).toBe(0);
        const wrong = at(bar, turn, midi => [midi + 1]);
        expect(wrong.extras).toHaveLength(2);
        for (const judge of [missing, wrong]) {
          expect(judge.returns).toEqual([]);
          const scores = scoresOf(judge);
          expect(scores[bar - 1]).toBeLessThan(FIRM);
          expect(scores.filter(score => score! < FIRM)).toHaveLength(1);
        }
      }
    // Left out both times, they were never played.
    const never = judged(
      piece,
      play(WITH, (t, bar) => (bar === 3 && t.hand === 'right' && t.tick % 16 >= 8 ? [] : [t.midi])),
    ).judge;
    expect(countOf(never, 'missed')).toBe(2);
    expect(countOf(never, 'fixed')).toBe(0);
    // The last notes before the sign.
    const short = judged(
      piece,
      play(WITH, (t, bar) => (bar === 5 && t.tick % 16 === 12 ? [] : [t.midi])),
    ).judge;
    expect(countOf(short, 'missed')).toBe(1);
    expect(short.returns).toEqual([]);
    // Wrong ones there belong to the bar before the sign, whichever way it leads.
    for (const [bar, turn] of [
      [5, 1],
      [4, 2],
      [10, 1],
    ]) {
      const judge = at(bar, turn, midi => [midi + 1]);
      expect(scoresOf(judge).flatMap((score, i) => (score! < 100 ? [i + 1] : []))).toEqual([bar]);
      expect(judge.returns).toEqual([]);
    }
  });
  it('do not hide a student who got stuck', () => {
    // On the second time they stop after bar 3 and take bar 2 again.
    const { judge, done } = judged(piece, play([1, 2, 3, 4, 5, 2, 3, 2, 3, 4, 6, 7, 8, 9, 10, 11]));
    expect(done).toBe(true);
    expect(judge.returns).toHaveLength(1);
    expect(reportOf(piece, judge).map(r => r.stops)).toEqual([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
    expect(countOf(judge, 'missed') + countOf(judge, 'fixed')).toBe(0);
  });
  it('judge what was played until the student stopped', () => {
    const { judge, ok, done } = judged(piece, play([1, 2, 3, 4, 5, 2, 3]));
    expect(ok).toBe(true);
    expect(done).toBe(false);
    expect(scoresOf(judge)).toEqual([...Array(5).fill(100), ...Array(6).fill(null)]);
  });
});

describe('passagesOf', () => {
  const bars = (scores: (number | null)[]) =>
    scores.map((score, i) => ({
      bar: i + 1,
      notes: 8,
      missed: 0,
      wrong: 0,
      swapped: 0,
      fixed: 0,
      offBeat: 0,
      extra: 0,
      stops: 0,
      slower: 0,
      hands: { right: 0, left: 0 },
      score,
    }));
  const ranges = (scores: (number | null)[]) => passagesOf(bars(scores)).map(({ from, to }) => [from, to]);
  it('joins neighbours, goes on to the next bar and starts from the hardest', () => {
    expect(ranges([100, 100, 100])).toEqual([]);
    expect(ranges([100, 70, 100, 100])).toEqual([[2, 3]]);
    expect(ranges([100, 100, 70])).toEqual([[2, 3]]);
    expect(ranges([100, 70, null])).toEqual([[1, 2]]);
    expect(ranges([80, 100, 80, 100, 100, 40, 50, 100])).toEqual([
      [6, 7],
      [1, 3],
    ]);
    // A long stretch becomes passages that fit in the head.
    expect(ranges([10, 20, 30, 40, 50, 60])).toEqual([
      [1, 3],
      [4, 6],
    ]);
    expect(ranges(Array(40).fill(0))).toHaveLength(4);
  });
  it('gives the mean of a passage in a run', () => {
    expect(scoreIn([100, 50, 70, null], { from: 2, to: 3 })).toBe(60);
    expect(scoreIn([100, 50, 70, null], { from: 3, to: 4 })).toBe(70);
    expect(scoreIn([100, null], { from: 2, to: 2 })).toBeNull();
  });
  it('sees the bar that went slower than the rest', () => {
    const { judge } = judged(prelude, perform(prelude, { slower: bar => (bar === 11 ? 1.8 : 1) }));
    const reports = reportOf(prelude, judge);
    expect(reports[10].slower).toBeGreaterThan(60);
    expect(passagesOf(reports)).toEqual([
      { from: 11, to: 12, why: expect.stringMatching(/andamento até \d+% abaixo do resto/) },
    ]);
    // Slowing down at the end is music.
    const ending = judged(prelude, perform(prelude, { slower: bar => (bar >= 15 ? 1.4 : 1) }));
    expect(passagesOf(reportOf(prelude, ending.judge))).toEqual([]);
  });
});
