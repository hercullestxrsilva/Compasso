import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { backupTables, makeBackupZip, openBackup } from '../src/backup';
import { db } from '../src/db';
import { BOOK_FORMAT, exerciseOf, parseBook, type BookPiece } from '../src/sightreading/book';
import { importBook, removeBook } from '../src/sightreading/books';
import { targetsOf } from '../src/sightreading/generator';
import { insightOf, resultOf, TempoJudge, WaitJudge } from '../src/sightreading/judge';
import { bookProgress, levelAdvice, readingScore } from '../src/sightreading/model';
import { midiOf } from '../src/sightreading/music';
import { clefAlter, measuresOf, onlyHand, pulseOf } from '../src/sightreading/page';
import { parsePrefs } from '../src/sightreading/prefs';
import { recordReading } from '../src/sightreading/store';

/** Pieces written for the tests. */
const piece = (patch: Partial<BookPiece> = {}): BookPiece => ({
  number: '1',
  title: 'Subida',
  meter: '4/4',
  tempo: { figure: 'q', bpm: 100 },
  right: '(c4/1 d4 e4h) | f4 e4 d4h | c4w',
  left: 'c3w/5 | R | [c3,g3]w',
  ...patch,
});
const midis = (p: BookPiece, hand: 'right' | 'left') =>
  exerciseOf(p)
    .events.filter(e => e.hand === hand)
    .map(e => e.pitches.map(midiOf));
const file = (pieces: BookPiece[], title = 'Caderno de teste') =>
  new File([JSON.stringify({ format: BOOK_FORMAT, version: 1, title, pieces })], 'livro.json');

afterEach(async () => {
  for (const table of backupTables) await db.table(table).clear();
});

describe('exerciseOf', () => {
  it('places the figures of both hands in time', () => {
    const exercise = exerciseOf(piece());
    const right = exercise.events.filter(e => e.hand === 'right');
    expect(right.map(e => [e.tick, e.ticks])).toEqual([
      [0, 4],
      [4, 4],
      [8, 8],
      [16, 4],
      [20, 4],
      [24, 8],
      [32, 16],
    ]);
    expect(right.map(e => e.slur)).toEqual(['start', undefined, 'end', ...Array(4).fill(undefined)]);
    expect(right[0].finger).toBe(1);
    expect(midis(piece(), 'left')).toEqual([[48], [], [48, 55]]);
    expect(measuresOf(exercise).map(m => m.tick)).toEqual([0, 16, 32]);
    expect(pulseOf(exercise)).toMatchObject({ beat: 4, perBar: 4, beats: 12, ticks: 48, regular: true });
  });

  it('keeps a sign until the end of the bar, over a tie too, and applies the key signature', () => {
    const signs = piece({
      signature: ['c#'],
      right: 'f#4 f4 c4 cn4 | f4 c4 c4 f#4~ | f4 f4 r r',
      left: 'R | R | R',
    });
    expect(midis(signs, 'right').flat()).toEqual([66, 66, 61, 60, 65, 61, 61, 66, 66, 65]);
    const exercise = exerciseOf(signs);
    expect(exercise.events[0].pitches[0].sign).toBe(true);
    expect(exercise.events[1].pitches[0].sign).toBeFalsy();
    expect(clefAlter(exercise, 28)).toBe(1);
    expect(clefAlter(exercise, 31)).toBe(0);
    // A tied note is not pressed again.
    expect(targetsOf(exercise)).toHaveLength(9);
  });

  it('leaves a pickup at the end of its bar and follows a change of meter', () => {
    const pickup = exerciseOf(piece({ meter: '3/4', right: 'g4 | c5h. | c5h', left: 'r | c3h. | c3h' }));
    expect(pickup.events[0].tick).toBe(8);
    expect(pulseOf(pickup)).toMatchObject({ beats: 9, regular: true });
    const change = exerciseOf(piece({ right: 'c4w | 3/4 c4h. | 4/4 c4w', left: 'c3w | 3/4 c3h. | 4/4 c3w' }));
    expect(measuresOf(change).map(m => [m.tick, m.ticks, m.meter])).toEqual([
      [0, 16, '4/4'],
      [16, 12, '3/4'],
      [28, 16, '4/4'],
    ]);
    expect(pulseOf(change)).toMatchObject({ beats: 11, regular: false });
  });

  it('marks repetitions, accents and dynamics', () => {
    const exercise = exerciseOf(piece({ right: '|: {mf} c4w> :| d4w | e4w', left: '|: c3w :| R | R' }));
    expect(measuresOf(exercise)[0]).toMatchObject({ repeatFrom: true, repeatTo: true });
    expect(exercise.events[0]).toMatchObject({ accent: true, dynamic: 'mf' });
  });

  it('studies one hand alone', () => {
    const left = onlyHand(exerciseOf(piece()), 'left');
    expect(left.hands).toEqual(['left']);
    expect(left.events.every(e => e.hand === 'left')).toBe(true);
    expect(left.bars).toBe(3);
  });

  it.each([
    [{ right: 'c4 d4 | c4w | c4w' }, 'Peça 1'],
    [{ right: 'c4w | c4h | c4w' }, 'compasso 2'],
    [{ right: 'c4w | c4w c4 | c4w' }, 'compasso 2'],
    [{ right: 'c4w | h4w | c4w' }, 'mão direita'],
    [{ right: 'c4w | c4w' }, '2 compassos'],
    [{ right: '(c4w | c4w | c4w' }, 'ligadura ficou aberta'],
    [{ left: 'c3w | c3w | c3w~' }, 'mão esquerda'],
  ])('says where the text is wrong: %o', (patch, where) => {
    expect(() => exerciseOf(piece(patch))).toThrow(where);
  });
});

describe('reading a piece', () => {
  it('is judged like any exercise, and the advice is about pieces', () => {
    const exercise = exerciseOf(piece());
    const judge = new WaitJudge(exercise);
    for (const target of judge.targets) expect(judge.press(target.midi)).toBe('right');
    expect(resultOf(judge).score).toBe(100);

    const poor = new WaitJudge(exercise);
    for (const target of poor.targets) {
      poor.press(20);
      poor.press(target.midi);
    }
    expect(insightOf(exercise, poor)).not.toMatch(/nível/i);
  });
});

it('both hands on the same key take one press', () => {
  const meeting = exerciseOf(
    piece({ right: 'g4w | c5w | c5w', left: '[c4,g4]w | R | R', leftClef: 'treble' }),
  );
  const wait = new WaitJudge(meeting);
  expect(wait.targets).toHaveLength(5);
  expect(wait.press(67)).toBe('right');
  expect(wait.tick).toBe(0);
  expect(wait.press(60)).toBe('right');
  expect(wait.tick).toBe(16);

  const tempo = new TempoJudge(meeting, 0.15, 0.6);
  for (const [midi, time] of [
    [67, 0],
    [60, 0.01],
    [72, 2.4],
    [72, 4.8],
  ])
    expect(tempo.press(midi, time)).toBe('right');
  tempo.finish();
  expect(resultOf(tempo)).toMatchObject({ total: 5, right: 5, extra: 0, score: 100 });
});

describe('books', () => {
  it('refuses another file, a repeated number and a piece with an error', () => {
    const text = (value: unknown) => JSON.stringify(value);
    expect(() => parseBook('oi')).toThrow('não é um livro');
    expect(() => parseBook(text({ format: 'outro' }))).toThrow('não é um livro');
    expect(() => parseBook('null')).toThrow('não é um livro');
    const book = { format: BOOK_FORMAT, version: 1, title: 'Caderno' };
    expect(() => parseBook(text({ ...book, pieces: [piece(), { ...piece(), meter: 'x' }] }))).toThrow(
      '2ª peça',
    );
    expect(() => parseBook(text({ ...book, pieces: [piece(), piece()] }))).toThrow('número 1');
    expect(() => parseBook(text({ ...book, pieces: [piece({ right: 'c4w' })] }))).toThrow('Peça 1');
    expect(parseBook('\uFEFF' + text({ ...book, pieces: [piece()] })).pieces).toHaveLength(1);
  });

  it('replaces a book of the same title and keeps its results', async () => {
    const first = await importBook(file([piece()]));
    expect(first.replaced).toBe(false);
    const again = await importBook(file([piece(), piece({ number: '2' })], 'caderno de TESTE'));
    expect(again).toMatchObject({ replaced: true, book: { id: first.book.id } });
    expect(await db.readingBooks.count()).toBe(1);
    await importBook(file([piece()], 'Outro'));
    expect(await db.readingBooks.count()).toBe(2);
    await removeBook(first.book.id);
    expect((await db.readingBooks.toArray()).map(b => b.title)).toEqual(['Outro']);
  });

  it('keeps what was read of each piece, apart from the levels, and travels in the backup', async () => {
    const { book } = await importBook(file([piece(), piece({ number: '2' })]));
    const result = {
      book: book.id,
      piece: '1',
      title: 'Subida',
      meter: '4/4',
      bars: 3,
      hands: 'both',
      mode: 'wait',
      input: 'midi',
    } as const;
    const at = new Date().toISOString();
    await recordReading(30, at, 'both', { ...result, attempt: 1, score: 60 });
    await recordReading(30, at, 'both', { ...result, attempt: 2, score: 90 });
    const readings = await db.readings.toArray();
    expect(bookProgress(readings, book.id).get('1')).toEqual({ times: 2, first: 60, best: 90 });
    expect(bookProgress(readings, book.id).has('2')).toBe(false);
    expect(bookProgress(readings, 'outro').size).toBe(0);
    expect(readings.map(readingScore).sort()).toEqual([60, 90]);
    expect(levelAdvice(readings, 1)).toBeNull();
    expect((await db.sessions.toArray())[0].note).toBe('2 peças de livro, 75% em média');

    const { blob, summary } = await makeBackupZip();
    expect(summary).toMatchObject({ readings: 2, readingBooks: 1 });
    await db.readingBooks.clear();
    await db.readings.clear();
    await (await openBackup(blob)).apply();
    expect(await db.readingBooks.toArray()).toEqual([book]);
    expect(await db.readings.toArray()).toMatchObject([{ piece: '1' }, { piece: '1' }]);
  });
});

it('remembers the book, and preferences from before still open', () => {
  expect(parsePrefs('{"level":4}')).toMatchObject({ level: 4, source: 'generated', bookTempo: 70 });
  const chosen = { source: 'book', book: 'b', piece: '2a', bookTempo: 50 };
  expect(parsePrefs(JSON.stringify(chosen))).toMatchObject(chosen);
  expect(parsePrefs('{"source":"x","piece":7,"bookTempo":33}')).toMatchObject({
    source: 'generated',
    piece: '',
    bookTempo: 70,
  });
});
