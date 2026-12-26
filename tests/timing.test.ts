import { describe, expect, it } from 'vitest';
import { BOOK_FORMAT, exerciseOf, parseBook } from '../src/sightreading/book';
import { targetsOf, type Exercise } from '../src/sightreading/generator';
import { TempoJudge, turnsOf, WaitJudge } from '../src/sightreading/judge';
import { measuredOf, readingSchema, type Reading } from '../src/sightreading/model';
import { onlyHand } from '../src/sightreading/page';
import { comparedTo, evennessText, timingOf } from '../src/sightreading/timing';
import { defaultScaleChoices, scaleBook, scaleNumber } from '../src/warmups/scale-book';

const scale = (number: string, octaves: 1 | 2 = 2) => {
  const book = scaleBook({ ...defaultScaleChoices, octaves });
  return exerciseOf(
    book.pieces.find(p => p.number === scaleNumber(number, { octaves, pattern: 'octaves' }))!,
  );
};
const QUARTER = 4;
/** Seconds of a sixteenth, at a tempo in quarters. */
const sixteenth = (bpm: number) => 60 / bpm / QUARTER;

/** Plays every moment of the page; `span` says how long the way to each one takes, in seconds. */
function play(
  exercise: Exercise,
  span: (ticks: number, index: number, tick: number) => number,
  { apart = 0, wrong = -1 } = {},
) {
  const judge = new WaitJudge(exercise);
  let time = 100,
    last = 0;
  const ticks = [...new Set(targetsOf(exercise).map(t => t.tick))];
  ticks.forEach((tick, i) => {
    if (i) time += span(tick - last, i, tick);
    last = tick;
    if (i === wrong) judge.press(1, time - 0.5);
    judge.pending.forEach((target, n) => judge.press(target.midi, time + n * apart));
  });
  expect(judge.done).toBe(true);
  return timingOf(exercise, judge, QUARTER);
}
/** The same numbers every time, spread between -1 and 1 without a pattern. */
const noise = (i: number) => 2 * ((((i * 7919) % 104729) * 0.7548776662 + i * i * 0.5698402909) % 1) - 1;

describe('tempo and evenness of what was played', () => {
  it('finds the tempo of an even performance, whatever it is', () => {
    for (const bpm of [32, 60, 72, 118, 200])
      expect(play(scale('C-major'), ticks => ticks * sixteenth(bpm))).toEqual({
        bpm,
        variation: 0,
        ms: 0,
        pauses: 0,
        remark: '',
        even: true,
      });
  });

  it('does not take two hands slightly apart for unevenness', () => {
    const timing = play(scale('C-major'), ticks => ticks * sixteenth(80), { apart: 0.025 });
    expect(timing).toMatchObject({ bpm: 80, variation: 0, even: true });
  });

  it('follows the rhythm of the page, not only equal notes', () => {
    const book = parseBook(
      JSON.stringify({
        format: BOOK_FORMAT,
        version: 1,
        title: 'Ritmos',
        pieces: [
          {
            number: '1',
            title: 'Passeio',
            meter: '4/4',
            right: 'c4q d4e e4e f4h | g4q. f4e e4q d4q | c4e d4e e4e f4e g4h',
            left: 'c3h g3h | c3w | g3h c3h',
          },
        ],
      }),
    );
    expect(play(exerciseOf(book.pieces[0]), ticks => ticks * sixteenth(66))).toMatchObject({
      bpm: 66,
      variation: 0,
    });
  });

  it('measures how far the notes are from the pulse', () => {
    const amounts = [0.05, 0.1, 0.2, 0.3].map(most =>
      play(scale('C-major'), (ticks, i) => ticks * sixteenth(60) * (1 + most * noise(i)))!,
    );
    // Numbers spread evenly up to `most` are half of it away from the middle, on average.
    amounts.forEach(({ variation, ms, bpm }, i) => {
      const expected = [2.5, 5, 10, 15][i];
      expect(Math.abs(variation - expected)).toBeLessThanOrEqual(1.5);
      // An eighth note at 60 lasts 500 ms.
      expect(Math.abs(ms - 5 * expected)).toBeLessThanOrEqual(8);
      expect(Math.abs(bpm - 60)).toBeLessThanOrEqual(3);
    });
    expect(amounts.map(a => evennessText(a.variation))).toEqual([
      'muito regular',
      'muito regular',
      expect.stringMatching(/regular$/),
      'um pouco irregular',
    ]);
    expect(evennessText(30)).toBe('irregular');
  });

  it('tells a stop from uneven notes, and where it was', () => {
    const stopped = play(scale('C-major'), (ticks, i) => ticks * sixteenth(60) + (i === 11 ? 1.2 : 0));
    expect(stopped).toMatchObject({ bpm: 60, variation: 0, pauses: 1, even: false });
    // Eight eighth notes a bar: the twelfth note is the Sol of the second bar.
    expect(stopped!.remark).toBe('Você parou uma vez, antes de Sol, no compasso 2.');
    const twice = play(
      scale('C-major'),
      (ticks, i) => ticks * sixteenth(60) + (i === 11 ? 0.8 : i === 20 ? 2 : 0),
    );
    expect(twice!.pauses).toBe(2);
    expect(twice!.remark).toContain('Você parou 2 vezes. A pausa mais longa foi antes de');
    expect(twice!.remark).toContain('no compasso 3');
  });

  it('notices the passages of the thumb that take longer', () => {
    const exercise = onlyHand(scale('G-major'), 'right');
    const turned = new Set([...turnsOf(exercise)].map(event => exercise.events[event].tick));
    expect(turned.size).toBeGreaterThanOrEqual(3);
    const timing = play(exercise, (ticks, _, tick) => ticks * sixteenth(60) * (turned.has(tick) ? 1.3 : 1));
    expect(timing).toMatchObject({ bpm: 60, pauses: 0, even: false });
    expect(timing!.remark).toBe(
      'Nas passagens do polegar da mão direita, você demora 30% a mais do que nas outras notas.',
    );
  });

  it('finds the hand whose thumb is late when both play', () => {
    const exercise = scale('C-major');
    const left = new Set(
      [...turnsOf(exercise)]
        .map(event => exercise.events[event])
        .filter(e => e.hand === 'left')
        .map(e => e.tick),
    );
    const timing = play(
      exercise,
      (ticks, i, tick) => ticks * sixteenth(60) * (1 + 0.08 * noise(i) + (left.has(tick) ? 0.25 : 0)),
    );
    expect(timing!.remark).toMatch(/^Nas passagens do polegar da mão esquerda, você demora [23]\d% a mais/);
  });

  it('separates speeding up from being uneven', () => {
    const timing = play(scale('C-major'), (ticks, i) => ticks * sixteenth(60 + i));
    expect(timing!.variation).toBeLessThanOrEqual(3);
    expect(timing!.remark).toMatch(/^Você acelerou: começou perto de 6\d e terminou perto de 8\d BPM\.$/);
    expect(timing!.even).toBe(false);
    expect(play(scale('C-major'), (ticks, i) => ticks * sixteenth(90 - i))!.remark).toMatch(
      /^Você desacelerou/,
    );
  });

  it('points at the bar that was least even', () => {
    const timing = play(
      scale('C-major'),
      (ticks, i) => ticks * sixteenth(60) * (1 + (i > 16 && i < 24 ? 0.6 : 0.12) * noise(i)),
    );
    expect(timing!.remark).toBe('O compasso 3 foi o menos regular.');
  });

  it('leaves out the search for a wrong note, and says nothing with too few notes', () => {
    const timing = play(scale('C-major'), (ticks, i) => ticks * sixteenth(60) + (i === 5 ? 3 : 0), {
      wrong: 5,
    });
    expect(timing).toMatchObject({ bpm: 60, variation: 0, pauses: 0 });
    const exercise = scale('C-major', 1);
    const judge = new WaitJudge(exercise);
    judge.targets.slice(0, 12).forEach((t, i) => judge.press(t.midi, i));
    expect(timingOf(exercise, judge, QUARTER)).toBeNull();
    // Without the time of the keys there is nothing to measure.
    const silent = new WaitJudge(exercise);
    while (!silent.done) silent.press(silent.pending[0].midi);
    expect(timingOf(exercise, silent, QUARTER)).toBeNull();
  });

  it('with the metronome, takes the finer clock of the piano', () => {
    const exercise = scale('C-major');
    const judge = new TempoJudge(exercise, sixteenth(60), 1);
    for (const { midi, tick } of judge.targets) {
      const time = tick * sixteenth(60);
      // The clock of the audio only moves every 40 ms here.
      judge.press(midi, Math.floor(time / 0.04) * 0.04, 500 + time);
    }
    expect(timingOf(exercise, judge, QUARTER)).toMatchObject({ bpm: 60, variation: 0 });
  });

  it('stays within what a reading can keep, however fast or slow', () => {
    for (const span of [0, 0.0001, 40]) {
      const { bpm, variation, pauses } = play(scale('C-major'), () => span)!;
      const reading = {
        id: 'a',
        sessionId: 's',
        createdAt: '2026-12-26T10:00:00.000Z',
        meter: '4/4',
        bars: 4,
        hands: 'both',
        mode: 'wait',
        input: 'midi',
        attempt: 1,
        seconds: 9,
        playedBpm: bpm,
        variation,
        pauses,
      };
      expect(readingSchema.safeParse(reading).success).toBe(true);
    }
  });
});

describe('one time against another', () => {
  const before = { bpm: 60, variation: 10, pauses: 0 };
  it('says what changed, and ignores what is too small to hear', () => {
    expect(comparedTo(before, { bpm: 72, variation: 6, pauses: 0 })).toBe('mais rápido e mais regular');
    expect(comparedTo(before, { bpm: 50, variation: 14, pauses: 0 })).toBe('mais devagar e menos regular');
    expect(comparedTo(before, { bpm: 61, variation: 6, pauses: 0 })).toBe(
      'no mesmo andamento e mais regular',
    );
    expect(comparedTo(before, { bpm: 70, variation: 9, pauses: 0 })).toBe(
      'mais rápido e com a mesma regularidade',
    );
    expect(comparedTo(before, { bpm: 61, variation: 11, pauses: 0 })).toBe('quase igual');
    // Stopping counts more than small differences between the notes.
    expect(comparedTo(before, { bpm: 60, variation: 5, pauses: 2 })).toBe(
      'no mesmo andamento e menos regular',
    );
  });

  it('lists the measured times of a piece, newest first', () => {
    const reading = (id: string, day: number, patch: Partial<Reading>) =>
      ({ id, piece: 'C-major', createdAt: `2026-12-${day}T10:00:00.000Z`, ...patch }) as Reading;
    const list = [
      reading('a', 20, { playedBpm: 60, variation: 9 }),
      reading('b', 24, { playedBpm: 72, variation: 0 }),
      reading('c', 25, {}),
      reading('d', 25, { piece: 'G-major', playedBpm: 80, variation: 5 }),
      reading('e', 22, { playedBpm: 66, variation: 7 }),
    ];
    expect(measuredOf(list, 'C-major').map(r => r.id)).toEqual(['b', 'e', 'a']);
  });
});
