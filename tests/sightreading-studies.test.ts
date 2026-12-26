import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { backupTables, makeBackupZip, openBackup } from '../src/backup';
import { db } from '../src/db';
import { BOOK_FORMAT, exerciseOf, parseBook, type BookPiece } from '../src/sightreading/book';
import { importBook } from '../src/sightreading/books';
import type { PrintedExercise } from '../src/sightreading/generator';
import { insightOf, resultOf, TempoJudge, WaitJudge } from '../src/sightreading/judge';
import { bookProgress, type Reading } from '../src/sightreading/model';
import { midiOf } from '../src/sightreading/music';
import { pulseAt, pulseOf } from '../src/sightreading/page';
import { soundingNotes } from '../src/sightreading/player';
import { recordReading } from '../src/sightreading/store';

/** Studies written for the tests: what a technique book has and a reading book does not. */
const study = (patch: Partial<BookPiece> = {}): BookPiece => ({
  number: '1',
  title: 'Presto',
  meter: '2/4',
  tempo: { figure: 'q', bpm: 100 },
  right: 'c4h',
  left: 'R',
  ...patch,
});
const right = (text: string, patch: Partial<BookPiece> = {}) =>
  exerciseOf(study({ right: text, ...patch })).events.filter(e => e.hand === 'right');
const file = (use?: string) =>
  new File(
    [JSON.stringify({ format: BOOK_FORMAT, version: 1, title: 'Técnica', use, pieces: [study()] })],
    'livro.json',
  );

afterEach(async () => {
  for (const table of backupTables) await db.table(table).clear();
});

describe('the figures of a study', () => {
  it('reads thirty-seconds and double dots', () => {
    expect(
      right('c4t d4t e4t f4t g4e.. a4t', { meter: '3/8', tempo: undefined }).map(e => [e.tick, e.ticks]),
    ).toEqual([
      [0, 0.5],
      [0.5, 0.5],
      [1, 0.5],
      [1.5, 0.5],
      [2, 3.5],
      [5.5, 0.5],
    ]);
  });

  it('reads five, six and seven notes in the time of four, and both hands meet after them', () => {
    const exercise = exerciseOf(
      study({
        meter: '4/4',
        right:
          "c4t5 d4t5 e4t5 d4t5 c4t5 g4ev c4s6 d4s6 e4s6 f4s6 e4s6 d4s6 c4s7 d4s7 e4s7 f4s7 g4s7 f4s7 e4s7 d4q'",
        left: 'c3 e3 g3 c3',
      }),
    );
    const events = exercise.events.filter(e => e.hand === 'right');
    expect(events.slice(0, 6).map(e => e.ticks)).toEqual([0.4, 0.4, 0.4, 0.4, 0.4, 2]);
    expect([5, 6, 12, 19].map(i => events[i].tick)).toEqual([2, 4, 8, 12]);
    expect(events[0].tuplet).toEqual({ notes: 5, time: 4 });
    expect(events[5]).toMatchObject({ marks: ['staccatissimo'] });
    expect(events[19]).toMatchObject({ marks: ['staccato'] });
    // The left hand plays with the first note of each group.
    const wait = new WaitJudge(exercise);
    for (const target of wait.targets) expect(wait.press(target.midi)).toBe('right');
    expect(() => right('c4s5 d4s5 e4s5 c4 c4e.')).toThrow('quiáltera incompleta');
  });

  it('writes an octave line as printed and sounds an octave higher', () => {
    const events = right('c5q @8 c5 | f#5 f5 | @0 f5h', { left: 'R | R | R' });
    expect(events.map(e => e.pitches.map(midiOf))).toEqual([[72], [84], [90], [90], [77]]);
    expect(events.map(e => e.octave)).toEqual([undefined, 1, 1, 1, undefined]);
    // The sign belongs to the printed place, and ends with the bar.
    expect(events[3].pitches[0].sign).toBeUndefined();
  });

  it('keeps grace notes and trills beside their note, out of the rhythm', () => {
    const [first, second] = right('&b4,c#5 d5q c5*', { signature: ['f#'] });
    expect(first.graces?.map(midiOf)).toEqual([71, 73]);
    expect([first.tick, second.tick, second.ticks]).toEqual([0, 4, 4]);
    // The note above follows the signs of the bar and of the key.
    expect(midiOf(second.trill!)).toBe(74);
    expect(midiOf(right('e4h*', { signature: ['f#'] })[0].trill!)).toBe(66);
  });

  it('explains what does not make sense', () => {
    expect(() => right('c4q d4 &e4')).toThrow('o adorno não tem uma nota depois dele');
    expect(() => right('c4q &d4 r')).toThrow('é uma pausa');
    expect(() => right('@8 c4h // c3h @0 | c4h', { left: 'R | R' })).toThrow('linha de oitava');
  });
});

describe('ornaments under the hands', () => {
  const page = exerciseOf(study({ right: '&b4 c5q d5q*' }));
  const [grace, main, trilled, above] = [71, 72, 74, 76];

  it('may be played or left out without a mistake, at one’s own pace', () => {
    const played = new WaitJudge(page);
    expect([grace, main, trilled, above, trilled].map(m => played.press(m))).toEqual([
      'ignored',
      'right',
      'right',
      'ignored',
      'ignored',
    ]);
    const plain = new WaitJudge(page);
    for (const midi of [main, trilled]) plain.press(midi);
    for (const judge of [played, plain])
      expect(resultOf(judge)).toMatchObject({ total: 2, right: 2, extra: 0, score: 100 });
  });

  it('do not count with the metronome either, and any other key still does', () => {
    const judge = new TempoJudge(page, 0.15, 0.6);
    judge.press(grace, -0.07);
    judge.press(main, 0);
    for (const [i, midi] of [trilled, above, trilled, above, trilled].entries())
      judge.press(midi, 0.6 + i * 0.1);
    judge.press(65, 0.9);
    judge.finish();
    expect(resultOf(judge)).toMatchObject({ total: 2, right: 2, extra: 1 });
  });

  it('sound in the example', () => {
    const notes = soundingNotes(page).sort((a, b) => a.tick - b.tick);
    // On the first beat there is no time before the note: the grace note starts with it.
    expect(notes[0].tick).toBe(0);
    const trill = notes.filter(n => n.tick >= 4).map(n => n.midi);
    expect(trill.length % 2).toBe(1);
    expect(new Set(trill)).toEqual(new Set([trilled, above]));
    expect(trill.at(-1)).toBe(trilled);
  });
});

describe('the pulse of a slow study', () => {
  const at = (meter: string, figure: string, bpm: number) =>
    pulseAt(
      exerciseOf(
        study({ meter, tempo: { figure, bpm: 100 } as BookPiece['tempo'], right: 'R', left: 'R' }),
      ) as PrintedExercise,
      bpm,
    );
  it('counts what is inside a figure that is too long', () => {
    expect(at('2/2', 'h', 100)).toEqual({ beat: 8, bpm: 100 });
    expect(at('2/2', 'h', 43)).toEqual({ beat: 4, bpm: 86 });
    expect(at('6/8', 'h.', 48)).toEqual({ beat: 6, bpm: 96 });
    expect(at('6/8', 'h.', 16)).toEqual({ beat: 2, bpm: 96 });
    expect(at('3/4', 'h.', 30)).toEqual({ beat: 4, bpm: 90 });
    expect(at('6/8', 'q.', 20)).toEqual({ beat: 2, bpm: 60 });
    expect(at('4/4', 'q', 40)).toEqual({ beat: 4, bpm: 40 });
  });
  it('and the bars keep their length', () => {
    const exercise = exerciseOf(
      study({ meter: '2/2', tempo: { figure: 'h', bpm: 100 }, right: 'R', left: 'R' }),
    );
    expect(pulseOf(exercise)).toMatchObject({ beat: 8, perBar: 2 });
    expect(pulseOf(exercise, 4)).toMatchObject({ beat: 4, perBar: 4 });
  });
});

describe('a study with no metronome number', () => {
  it('may say what to count', () => {
    const plain = exerciseOf(study({ meter: '6/8', tempo: { figure: 'q.' }, right: 'R', left: 'R' }));
    expect(plain.printed).toMatchObject({ beat: 6, tempo: {} });
    expect(plain.printed.tempo?.bpm).toBeUndefined();
    expect(exerciseOf(study({ meter: '6/8', tempo: undefined, right: 'R', left: 'R' })).printed.beat).toBe(2);
  });
  it('goes on from its last tempo, whatever the order of the readings', () => {
    const reading = (createdAt: string, bpm?: number) =>
      ({ book: 'b', piece: '1', hands: 'both', attempt: 1, createdAt, bpm, score: 95 }) as Reading;
    const readings = [
      reading('2026-01-03T10:00:00.000Z', 72),
      reading('2026-01-01T10:00:00.000Z', 90),
      // Without the metronome there is no tempo to remember.
      reading('2026-01-04T10:00:00.000Z'),
    ];
    for (const list of [readings, readings.toReversed()])
      expect(bookProgress(list, 'b').get('1')).toMatchObject({ lastBpm: 72, sureBpm: 90 });
  });
});

describe('a technique book', () => {
  it('says where it is used, keeps that in the backup and refuses another use', async () => {
    const { book } = await importBook(file('warmup'));
    expect(book.use).toBe('warmup');
    const { blob } = await makeBackupZip();
    await db.readingBooks.clear();
    await (await openBackup(blob)).apply();
    expect(await db.readingBooks.toArray()).toEqual([book]);
    expect(parseBook(await file().text())).not.toHaveProperty('use');
    await expect(importBook(file('outro'))).rejects.toThrow();
  });

  it('keeps its time in a session of its own, with the fastest tempo that is sure', async () => {
    const at = new Date().toISOString();
    const result = {
      book: 'b',
      piece: '1',
      title: 'Presto',
      use: 'warmup',
      meter: '2/4',
      bars: 1,
      hands: 'both',
      mode: 'tempo',
      input: 'midi',
    } as const;
    const play = (attempt: number, bpm: number, score: number) =>
      recordReading(30, at, 'both', { ...result, attempt, bpm, score }, 'Aquecimento · Técnica');
    await play(1, 60, 95);
    await play(2, 80, 92);
    await play(3, 100, 70);
    // One hand alone does not make the study sure.
    const alone = { ...result, hands: 'right', attempt: 4, bpm: 100, score: 98 } as const;
    await recordReading(30, at, 'right', alone, 'Aquecimento · Técnica');
    await recordReading(30, at, 'both', { ...result, use: undefined, attempt: 1, score: 50 });
    const sessions = (await db.sessions.toArray()).map(s => [s.title, s.activeSeconds, s.note]);
    expect(sessions).toHaveLength(2);
    expect(sessions).toContainEqual(['Aquecimento · Técnica', 120, '4 estudos, 89% em média']);
    const studies = (await db.readings.toArray()).filter(r => r.use === 'warmup');
    expect(bookProgress(studies, 'b').get('1')).toMatchObject({ times: 4, best: 98, sureBpm: 80 });
  });

  it('gives advice about repeating, not about reading', () => {
    const exercise = exerciseOf(study());
    const judge = new WaitJudge(exercise);
    judge.press(60);
    expect(insightOf(exercise, judge, true)).toContain('suba um pouco o andamento');
    expect(insightOf(exercise, judge)).toContain('Leitura segura');
  });
});
