import { describe, expect, it } from 'vitest';
import {
  generateExercise,
  targetsOf,
  type Exercise,
  type ReadingEvent,
  type ReadingOptions,
} from '../src/sightreading/generator';
import { allKeys, levels, meters, type Meter } from '../src/sightreading/levels';
import {
  keyName,
  letterOf,
  midiOf,
  pitchName,
  signatureAlter,
  tonicLetterIndex,
} from '../src/sightreading/music';
import { insightOf, resultOf, TempoJudge, tolerance, WaitJudge } from '../src/sightreading/judge';

const auto = { hands: 'auto', key: 'auto', meter: 'auto', bars: 0 } as const;
const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const line = (exercise: Exercise, hand: 'right' | 'left') => exercise.events.filter(e => e.hand === hand);

describe('notes', () => {
  it('spells pitches from the key signature', () => {
    expect(midiOf({ step: 28, alter: 0 })).toBe(60);
    expect(pitchName({ step: 31, alter: 1 })).toBe('Fá♯');
    expect(keyName('F#m')).toBe('Fá♯ menor');
    expect(keyName('Bb')).toBe('Si♭ maior');
    const altered = (key: string) => [0, 1, 2, 3, 4, 5, 6].map(letter => signatureAlter(key, letter));
    expect(altered('C')).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(altered('D')).toEqual([1, 0, 0, 1, 0, 0, 0]);
    expect(altered('Eb')).toEqual([0, 0, -1, 0, 0, -1, -1]);
    expect(altered('Db')).toEqual([0, -1, -1, 0, -1, -1, -1]);
    expect(altered('C#m')).toEqual([1, 1, 0, 1, 1, 0, 0]);
  });
});

describe('generateExercise', () => {
  it('gives the same exercise for the same seed and another one for the next', () => {
    const options: ReadingOptions = { level: 6, ...auto };
    expect(generateExercise(options, 42)).toEqual(generateExercise(options, 42));
    expect(generateExercise(options, 42)).not.toEqual(generateExercise(options, 43));
  });

  /** Checks one exercise as a whole; problems are gathered first, since `expect` per note is slow. */
  const check = (options: ReadingOptions, seed: number) => {
    const exercise = generateExercise(options, seed);
    const level = levels[options.level - 1];
    const { bar } = meters[exercise.meter];
    const problems: string[] = [];
    const must = (ok: boolean, problem: string) => {
      if (!ok) problems.push(problem);
    };
    for (const hand of exercise.hands) {
      // Every bar is full: each figure starts where the previous one ended and none crosses a bar line.
      let at = 0;
      for (const e of line(exercise, hand)) {
        must(e.tick === at, `${hand} ${e.tick}: gap or overlap`);
        at += e.ticks;
        must(Math.floor((at - 1) / bar) === Math.floor(e.tick / bar), `${hand} ${e.tick}: crosses the bar`);
        must([1, 2, 3, 4, 6, 8, 12, 16].includes(e.ticks) || !e.pitches.length, `${e.tick}: odd length`);
        const midi = e.pitches.map(midiOf);
        must(
          midi.every((n, i) => !i || n > midi[i - 1]),
          `${hand} ${e.tick}: chord out of order`,
        );
        // A hand reaches at most an octave.
        must(!midi.length || midi.at(-1)! - midi[0] <= 12, `${hand} ${e.tick}: chord too wide`);
        for (const p of e.pitches) {
          must(Math.abs(p.alter) <= 1, `${hand} ${e.tick}: double accidental`);
          must(p.step >= 14 && p.step <= 42, `${hand} ${e.tick}: off the staff`);
          must(hand === 'right' ? p.step >= 28 : p.step < 28, `${hand} ${e.tick}: wrong side of middle C`);
        }
      }
      must(at === bar * exercise.bars, `${hand}: ends at ${at}`);
    }
    // The hands never cross.
    const pitches = (hand: 'right' | 'left') => line(exercise, hand).flatMap(e => e.pitches.map(midiOf));
    must(Math.max(...pitches('left')) < Math.min(...pitches('right')), 'hands cross');

    // The melody keeps to the level's leaps and position.
    const tune = line(exercise, exercise.hands[0])
      .filter(e => e.pitches.length)
      .map(e => e.pitches.at(-1)!.step);
    if (level.hands !== 'alternate')
      tune.forEach((step, i) =>
        must(!i || Math.abs(step - tune[i - 1]) <= level.maxLeap, `leap at note ${i + 1}`),
      );
    must(Math.max(...tune) - Math.min(...tune) < level.span, 'melody wider than the position');
    // It ends at home.
    const last = exercise.events.filter(e => e.pitches.length && e.tick + e.ticks === bar * exercise.bars);
    must(
      last.some(e => e.pitches.some(p => letterOf(p.step - tonicLetterIndex(exercise.key)) === 0)),
      'does not end on the tonic',
    );
    expect(problems, `level ${options.level}, seed ${seed}, ${exercise.key} ${exercise.meter}`).toEqual([]);
    return exercise;
  };

  it.each(levels.map(l => l.level))('level %i writes full bars, within reach, ending on the tonic', level => {
    for (const seed of seeds) {
      const exercise = check({ level, ...auto }, seed);
      expect(levels[level - 1].keys).toContain(exercise.key);
      expect(levels[level - 1].meters).toContain(exercise.meter);
      expect(exercise.bars).toBe(levels[level - 1].bars);
    }
  });

  it('respects every choice of key, meter, hands and length at any level', () => {
    let seed = 1;
    for (const { level } of levels)
      for (const meter of Object.keys(meters) as Meter[])
        for (const key of allKeys)
          for (const hands of ['right', 'left', 'both'] as const) {
            const bars = [4, 8, 12][seed % 3];
            const exercise = check({ level, key, meter, hands, bars }, seed++);
            expect([exercise.key, exercise.meter, exercise.bars, ...exercise.hands]).toEqual([
              key,
              meter,
              bars,
              ...(hands === 'both' ? ['right', 'left'] : [hands]),
            ]);
          }
  });

  it('keeps the first levels in a five-finger position without accidentals, with the first finger', () => {
    for (const seed of seeds)
      for (const level of [1, 2, 3, 4, 5]) {
        const exercise = generateExercise({ level, ...auto }, seed);
        for (const hand of exercise.hands) {
          const events = line(exercise, hand).filter(e => e.pitches.length);
          const steps = events.flatMap(e => e.pitches.map(p => p.step));
          if (!steps.length) continue;
          expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(5);
          expect(events[0].finger).toBeGreaterThanOrEqual(1);
          expect(events[0].finger).toBeLessThanOrEqual(5);
          for (const e of events)
            for (const p of e.pitches) expect(p.alter).toBe(signatureAlter(exercise.key, p.step));
        }
      }
  });

  it('brings in ties, accidentals, chords, rests and 6/8 only where the level says so', () => {
    const uses = (level: number, has: (e: ReadingEvent, x: Exercise) => boolean) =>
      seeds.some(seed => {
        const x = generateExercise({ level, ...auto }, seed);
        return x.events.some(e => has(e, x));
      });
    const tied = (e: ReadingEvent) => !!e.tied,
      altered = (e: ReadingEvent, x: Exercise) =>
        e.pitches.some(p => p.alter !== signatureAlter(x.key, p.step)),
      chord = (e: ReadingEvent) => e.pitches.length > 1,
      shortest = (e: ReadingEvent) => e.ticks === 1;
    for (const has of [tied, altered, chord, shortest]) {
      expect(uses(4, has)).toBe(false);
      expect(uses(8, has)).toBe(true);
    }
    expect(uses(6, (_, x) => x.meter === '6/8')).toBe(false);
    expect(uses(7, (_, x) => x.meter === '6/8')).toBe(true);
  });

  it('asks for each written note once and never for the second half of a tie', () => {
    for (const seed of seeds) {
      const exercise = generateExercise({ level: 9, ...auto }, seed);
      const targets = targetsOf(exercise);
      expect(targets.length).toBe(
        exercise.events.filter(e => !e.tied).reduce((sum, e) => sum + e.pitches.length, 0),
      );
      expect(new Set(targets.map(t => t.id)).size).toBe(targets.length);
      expect(targets.map(t => t.tick)).toEqual(targets.map(t => t.tick).sort((a, b) => a - b));
      for (const [i, e] of exercise.events.entries())
        if (e.tied) expect(e.pitches).toEqual(exercise.events[i - 1].pitches);
    }
  });
});

/** Two bars of 4/4 in G major: G A B F# | G (right hand), G held (left hand). */
const tune: Exercise = {
  level: 4,
  key: 'G',
  meter: '4/4',
  bars: 2,
  hands: ['right', 'left'],
  events: [
    ...[32, 33, 34, 31].map((step, i) => ({
      hand: 'right' as const,
      tick: i * 4,
      ticks: 4,
      pitches: [{ step, alter: step === 31 ? 1 : 0 }],
    })),
    { hand: 'right', tick: 16, ticks: 16, pitches: [{ step: 32, alter: 0 }] },
    { hand: 'left', tick: 0, ticks: 16, pitches: [{ step: 18, alter: 0 }] },
    { hand: 'left', tick: 16, ticks: 16, pitches: [{ step: 18, alter: 0 }] },
  ],
};

describe('WaitJudge', () => {
  it('waits for both hands, in any order, and counts what was right at first sight', () => {
    const judge = new WaitJudge(tune);
    expect(judge.tick).toBe(0);
    expect(judge.press(67)).toBe('right');
    expect(judge.press(67)).toBe('ignored');
    expect(judge.tick).toBe(0);
    expect(judge.press(43)).toBe('right');
    expect(judge.tick).toBe(4);
    for (const midi of [69, 71]) judge.press(midi);
    // F natural instead of the F sharp of the key signature.
    expect(judge.press(65)).toBe('wrong');
    expect(judge.press(66)).toBe('right');
    judge.press(43);
    expect(judge.done).toBe(false);
    judge.press(67);
    expect(judge.done).toBe(true);
    expect(judge.press(60)).toBe('ignored');
    expect(resultOf(judge)).toEqual({
      total: 7,
      right: 6,
      fixed: 1,
      early: 0,
      late: 0,
      missed: 0,
      extra: 1,
      score: 86,
    });
    expect(insightOf(tune, judge)).toContain('todo Fá é Fá♯');
  });

  it('a hint counts the pending notes as helped', () => {
    const judge = new WaitJudge(tune);
    judge.press(43);
    judge.help();
    judge.press(67);
    expect([...judge.statuses.values()]).toEqual(['right', 'fixed']);
  });
});

describe('TempoJudge', () => {
  const beat = 1;
  const judgeOf = () => new TempoJudge(tune, beat / 4, beat);

  it('marks each note as in time, early, late or missed', () => {
    const judge = judgeOf();
    const { inTime, match } = tolerance(beat);
    expect(judge.press(60, -2)).toBe('ignored');
    expect(judge.press(43, -0.05)).toBe('right');
    expect(judge.press(67, inTime)).toBe('right');
    expect(judge.press(69, 1 - inTime - 0.05)).toBe('early');
    expect(judge.press(71, 2 + inTime + 0.05)).toBe('late');
    expect(judge.expire(3)).toBe(false);
    expect(judge.expire(3 + match + 0.01)).toBe(true);
    expect(judge.press(65, 3.5)).toBe('wrong');
    judge.press(43, 4);
    judge.press(67, 4);
    judge.finish();
    expect(resultOf(judge)).toMatchObject({ total: 7, right: 4, early: 1, late: 1, missed: 1, extra: 1 });
    // The wrong key and the note it left out count once: (4 + 1) / 7.
    expect(resultOf(judge).score).toBe(71);
  });

  it('extra keys beyond the missed notes lower the score, and silence scores zero', () => {
    const judge = judgeOf();
    for (const t of judge.targets) judge.press(t.midi, t.tick / 4);
    judge.press(60, 1.5);
    judge.finish();
    expect(resultOf(judge)).toMatchObject({ right: 7, extra: 1, score: 88 });
    const silent = judgeOf();
    silent.finish();
    expect(resultOf(silent)).toMatchObject({ missed: 7, score: 0 });
  });

  it('a repeated key takes the nearest note', () => {
    const repeated: Exercise = {
      ...tune,
      hands: ['right'],
      bars: 1,
      events: [0, 2, 4].map(tick => ({
        hand: 'right' as const,
        tick,
        ticks: 2,
        pitches: [{ step: 28, alter: 0 }],
      })),
    };
    const judge = new TempoJudge(repeated, 0.15, 0.6);
    for (const time of [0.02, 0.31, 0.6]) expect(judge.press(60, time)).toBe('right');
    expect(resultOf(judge).score).toBe(100);
  });

  it('names the habit of rushing', () => {
    const judge = judgeOf();
    for (const t of judge.targets) judge.press(t.midi, t.tick / 4 - 0.25);
    expect(insightOf(tune, judge)).toContain('correr');
  });
});
