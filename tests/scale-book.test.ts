import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { ScaleMode } from '../src/domain';
import { db } from '../src/db';
import { exerciseOf } from '../src/sightreading/book';
import { insightOf, resultOf, WaitJudge } from '../src/sightreading/judge';
import type { ReadingHand } from '../src/sightreading/generator';
import { midiOf, pitchName } from '../src/sightreading/music';
import { recordReading } from '../src/sightreading/store';
import {
  defaultScaleChoices,
  parseScaleChoices,
  SCALE_BOOK,
  scaleBook,
  scaleId,
  scaleNumber,
  scaleOfNumber,
  scales,
  scalesPlayed,
  type ScaleChoices,
} from '../src/warmups/scale-book';
import { knownLayouts } from '../src/warmups/layouts';

const open = (id: string, patch: Partial<ScaleChoices> = {}) => {
  const choices = { ...defaultScaleChoices, ...patch };
  const piece = scaleBook(choices).pieces.find(p => p.number === scaleNumber(id, choices.octaves))!;
  return exerciseOf(piece);
};
const line = (id: string, hand: ReadingHand, patch?: Partial<ScaleChoices>) =>
  open(id, patch).events.filter(e => e.hand === hand);
const keys = (id: string, hand: ReadingHand, patch?: Partial<ScaleChoices>) =>
  line(id, hand, patch).map(e => midiOf(e.pitches[0]));
const fingers = (id: string, hand: ReadingHand, patch: Partial<ScaleChoices> = {}) =>
  line(id, hand, { allFingers: true, ...patch })
    .map(e => e.finger)
    .join('');

afterEach(async () => {
  await db.sessions.clear();
  await db.readings.clear();
});

describe('scales written by the app', () => {
  const up: Record<ScaleMode, number[]> = {
    major: [0, 2, 4, 5, 7, 9, 11],
    'natural-minor': [0, 2, 3, 5, 7, 8, 10],
    'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
    'melodic-minor': [0, 2, 3, 5, 7, 9, 11],
  };
  const tonics: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  it('has the intervals of each form in every key, extension and distance', () => {
    expect(scales).toHaveLength(12 + 3 * 15);
    for (const octaves of [1, 2] as const)
      for (const apart of [1, 2] as const)
        for (const { tonic, mode } of scales) {
          const down = mode === 'melodic-minor' ? up['natural-minor'] : up[mode];
          const run = (steps: number[]) =>
            Array.from({ length: 7 * octaves + 1 }, (_, i) => 12 * Math.floor(i / 7) + steps[i % 7]);
          const shape = [...run(up[mode]), ...run(down).reverse().slice(1)];
          const right = keys(scaleId({ tonic, mode }), 'right', { octaves, apart }),
            left = keys(scaleId({ tonic, mode }), 'left', { octaves, apart });
          const sign = tonic.endsWith('#') ? 1 : tonic.endsWith('b') ? -1 : 0;
          expect(right[0] % 12).toBe((tonics[tonic[0]] + sign + 12) % 12);
          expect(right.map(k => k - right[0])).toEqual(shape);
          expect(left).toEqual(right.map(k => k - 12 * apart));
        }
  });

  it('writes one letter for each degree, with double sharps where the key asks', () => {
    const names = (id: string) =>
      line(id, 'right')
        .slice(0, 8)
        .map(e => pitchName(e.pitches[0]));
    expect(names('Ab-major')).toEqual(['Lá♭', 'Si♭', 'Dó', 'Ré♭', 'Mi♭', 'Fá', 'Sol', 'Lá♭']);
    expect(names('G#-harmonic-minor').at(-2)).toBe('Fá♯♯');
    expect(names('D#-melodic-minor').slice(-3, -1)).toEqual(['Si♯', 'Dó♯♯']);
    // Coming down, the melodic minor prints the signs that cancel the raised notes.
    const down = line('A-melodic-minor', 'right').slice(15, 18);
    expect(down.map(e => [pitchName(e.pitches[0]), !!e.pitches[0].sign])).toEqual([
      ['Sol', true],
      ['Fá', true],
      ['Mi', false],
    ]);
  });

  it('has the usual fingering, and prints it only where the hand turns', () => {
    expect(fingers('C-major', 'right')).toBe('12312341231234543213214321321');
    expect(fingers('C-major', 'left')).toBe('54321321432132123123412312345');
    expect(fingers('Bb-major', 'right', { octaves: 1 })).toBe('212312343213212');
    expect(fingers('F#-major', 'left', { octaves: 1 })).toBe('432132121231234');
    // Up with the fourth finger on the raised note, and down as the natural minor.
    expect(fingers('F#-melodic-minor', 'right')).toBe('34123412312341321321432132143');
    const shown = line('C-major', 'right').map(e => e.finger ?? 0);
    expect(shown.slice(0, 15).join('')).toBe('103100410310005');
  });

  it('never asks two neighbouring keys of the same finger, nor the thumb on a black key', () => {
    for (const { tonic, mode } of scales)
      for (const hand of ['right', 'left'] as const) {
        const notes = line(scaleId({ tonic, mode }), hand, { allFingers: true });
        notes.forEach(({ finger, pitches }, i) => {
          expect(finger).not.toBe(notes[i + 1]?.finger);
          if (finger === 1) expect([1, 3, 6, 8, 10]).not.toContain(midiOf(pitches[0]) % 12);
        });
      }
  });

  it('is the same scale as in the PDFs that Aquecimento knows', () => {
    for (const { rows } of knownLayouts)
      for (const [tonic, mode] of rows) expect(scaleOfNumber(scaleId({ tonic, mode }))).toBeDefined();
    expect(scaleOfNumber('F#-major-1')).toEqual({ tonic: 'F#', mode: 'major' });
    expect(scaleOfNumber('H-major')).toBeUndefined();
  });

  it('keeps the choices, one field at a time', () => {
    expect(parseScaleChoices(null)).toEqual(defaultScaleChoices);
    expect(parseScaleChoices('{"octaves":1,"apart":7,"allFingers":true}')).toEqual({
      octaves: 1,
      apart: 1,
      allFingers: true,
    });
    expect(parseScaleChoices('[')).toEqual(defaultScaleChoices);
  });

  it('points at the passages of the thumb when the mistakes are there', () => {
    const exercise = open('C-major', { octaves: 1 });
    const judge = new WaitJudge(exercise);
    const right = keys('C-major', 'right', { octaves: 1 });
    right.forEach((key, i) => {
      // F, where the thumb goes under, and E on the way back.
      if (i === 3 || i === 12) judge.press(key + 1);
      judge.press(key);
      judge.press(key - 12);
    });
    expect(resultOf(judge).fixed).toBe(4);
    expect(insightOf(exercise, judge, true)).toContain('passagens do polegar');
  });

  it('is counted in the history, and tells when each scale was last played', async () => {
    const at = new Date().toISOString();
    const result = {
      book: SCALE_BOOK,
      use: 'warmup',
      title: 'Sol maior',
      meter: '4/4',
      bars: 4,
      hands: 'both',
      mode: 'wait',
      input: 'midi',
      attempt: 1,
      score: 90,
    } as const;
    const title = 'Aquecimento · Escalas';
    await recordReading(40, at, 'both', { ...result, piece: 'G-major' }, title);
    await recordReading(20, at, 'both', { ...result, piece: 'G-major-1', score: 100 }, title);
    expect((await db.sessions.toArray()).map(s => [s.title, s.note])).toEqual([
      [title, '2 escalas, 95% em média'],
    ]);
    const played = scalesPlayed(await db.readings.toArray());
    expect([...played.keys()]).toEqual(['G-major']);
  });
});
