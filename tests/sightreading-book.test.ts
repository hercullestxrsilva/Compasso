import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { backupTables, makeBackupZip, openBackup } from '../src/backup';
import { db } from '../src/db';
import { BOOK_FORMAT, BookError, exerciseOf, parseBook, type BookPiece } from '../src/sightreading/book';
import { importBook, removeBook } from '../src/sightreading/books';
import { includedBeside, includedBooks } from '../src/sightreading/included';
import { targetsOf } from '../src/sightreading/generator';
import { insightOf, resultOf, TempoJudge, WaitJudge } from '../src/sightreading/judge';
import { bookProgress, levelAdvice, readingScore } from '../src/sightreading/model';
import { midiOf } from '../src/sightreading/music';
import {
  clefAlter,
  clefAt,
  excerptOf,
  measuresOf,
  onlyHand,
  pulseOf,
  signatureAt,
  tieSource,
} from '../src/sightreading/page';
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

  it('rests for a whole bar in any meter', () => {
    const rests = (patch: Partial<BookPiece>) =>
      exerciseOf(piece({ tempo: undefined, ...patch }))
        .events.filter(e => !e.pitches.length)
        .map(e => e.ticks);
    expect(rests({ meter: '5/4', right: 'R | c4h. d4h', left: 'c3h. d3h | R' })).toEqual([20, 20]);
    expect(rests({ meter: '9/8', right: 'R', left: 'c3h.~ c3.' })).toEqual([18]);
  });

  it('marks repetitions, accents and dynamics', () => {
    const exercise = exerciseOf(piece({ right: '|: {mf} c4w> :| d4w | e4w', left: '|: c3w :| R | R' }));
    expect(measuresOf(exercise)[0]).toMatchObject({ repeatFrom: true, repeatTo: true });
    expect(exercise.events[0]).toMatchObject({ marks: ['accent'], dynamic: 'mf' });
  });

  it('marks the endings of the first and the second time, which follow each other', () => {
    const exercise = exerciseOf(piece({ right: '|: c4w |1 d4w :|2 e4w', left: '|: c3w |1 d3w :|2 e3w' }));
    expect(measuresOf(exercise).map(m => [m.tick, m.ending, !!m.repeatTo])).toEqual([
      [0, undefined, false],
      [16, 1, true],
      [32, 2, false],
    ]);
    const wrong = (right: string, left = right) =>
      expect(() => exerciseOf(piece({ right, left }))).toThrow(BookError);
    wrong('c4w |1 d4w :| e4w');
    wrong('c4w | d4w :|2 e4w');
    wrong('c4w |1 d4w | e4w');
    wrong('c4w |1 d4w |1 e4w :|2 f4w');
    wrong('c4w |1 d4w :|2 e4w', 'c3w | d3w :| e3w');
  });

  it('lets a repeat sign divide a bar, and the beat goes on through it', () => {
    const exercise = exerciseOf(
      piece({
        right: 'c4q | c4h. :| |: d4q | e4w | c4h.',
        left: 'rq | c3h. :| |: rq | c3w | c3h.',
      }),
    );
    expect(measuresOf(exercise).map(m => [m.tick, m.ticks, m.into])).toEqual([
      [0, 16, undefined],
      [16, 12, undefined],
      [28, 4, 12],
      [32, 16, undefined],
      [48, 16, undefined],
    ]);
    expect(exercise.bars).toBe(4);
    expect(pulseOf(exercise)).toMatchObject({ perBar: 4, beats: 16, regular: true });
    expect(exercise.events.filter(e => e.hand === 'right').map(e => e.tick)).toEqual([12, 16, 28, 32, 48]);
    const wrong = (right: string) =>
      expect(() => exerciseOf(piece({ right, left: right }))).toThrow(BookError);
    wrong('c4w | c4h. :| d4q | e4w');
    wrong('c4w | c4h. | d4q | e4w');
    wrong('c4w | c4h. :| |: d4h | e4w');
  });

  it('reads triplets, and both hands meet after them', () => {
    const exercise = exerciseOf(
      piece({ right: 'c4e3 d4e3 e4e3 f4q3 g4e3 a4h | c4w | c4w', left: 'c3 d3 e3h | R | c3w' }),
    );
    const right = exercise.events.filter(e => e.hand === 'right');
    expect(right.slice(0, 6).map(e => Math.round(e.tick * 3))).toEqual([0, 4, 8, 12, 20, 24]);
    expect(right[5].tick).toBe(8);
    expect(right.map(e => !!e.tuplet)).toEqual([true, true, true, true, true, false, false, false]);
    const wait = new WaitJudge(exercise);
    for (const target of wait.targets) expect(wait.press(target.midi)).toBe('right');
    expect(resultOf(wait)).toMatchObject({ right: 12, score: 100 });
  });

  it('puts two parts on one staff, with ties that go on in either of them', () => {
    const exercise = exerciseOf(
      piece({
        right: 'g4h~ g4 f4 // c4 d4 e4h~ | [e4,g4]w | b4w // xh g#4h',
        left: 'c3w | [c3~,g3]h [c3,a3]h | c3w',
      }),
    );
    const parts = exercise.events.filter(e => e.hand === 'right').map(e => [e.part, e.tick, e.ticks]);
    expect(parts).toEqual([
      ['upper', 0, 8],
      ['upper', 8, 4],
      ['upper', 12, 4],
      ['lower', 0, 4],
      ['lower', 4, 4],
      ['lower', 8, 8],
      [undefined, 16, 16],
      ['upper', 32, 16],
      ['lower', 32, 8],
      ['lower', 40, 8],
    ]);
    // The E held by the lower part goes on in the chord; the G is played.
    const chord = exercise.events.findIndex(e => e.tick === 16 && e.hand === 'right');
    expect(exercise.events[chord].pitches.map(p => !!p.held)).toEqual([true, false]);
    expect(tieSource(exercise, chord, exercise.events[chord].pitches[0])).toEqual({ index: 5, pitch: 0 });
    expect(exercise.events.find(e => e.hidden)).toMatchObject({ pitches: [], ticks: 8 });
    // 16 heads (10 + 6), three of them held: G and E of the right hand, C of the left one.
    const heads = exercise.events.flatMap(e => e.pitches).length;
    expect([heads, targetsOf(exercise).length]).toEqual([16, 13]);
  });

  it('follows a sign from one part to the other in time order', () => {
    const exercise = exerciseOf(piece({ right: 'r f#5 f5 r // f5h f5h | R | R', left: 'R | R | R' }));
    // F natural first, then sharp for the whole staff.
    expect(exercise.events.filter(e => e.part && e.pitches.length).map(e => midiOf(e.pitches[0]))).toEqual([
      78, 78, 77, 78,
    ]);
  });

  it('changes clef and key signature on the way', () => {
    const exercise = exerciseOf(
      piece({
        signature: ['f#'],
        rightClef: 'bass',
        right: 'f3h @g f4h | key=bb b4w | key= b4w',
        left: 'R | key=bb R | key= @g R',
      }),
    );
    expect(
      midis(piece({ signature: ['bb'], right: 'b4w | b4w | key=f# f4w', left: 'R | R | key=f# R' }), 'right'),
    ).toEqual([[70], [70], [66]]);
    expect([0, 4, 8, 16].map(tick => clefAt(exercise, 'right', tick))).toEqual([
      'bass',
      'bass',
      'treble',
      'treble',
    ]);
    expect([16, 31, 32].map(tick => clefAt(exercise, 'left', tick))).toEqual(['bass', 'bass', 'treble']);
    expect([0, 16, 32].map(tick => signatureAt(exercise, tick).length)).toEqual([1, 1, 0]);
    expect(measuresOf(exercise)[2].signature).toEqual([]);
    expect([clefAlter(exercise, 31, 0), clefAlter(exercise, 34, 16), clefAlter(exercise, 34, 32)]).toEqual([
      1, -1, 0,
    ]);
  });

  it('reads every mark, together with a tie, a finger and a slur', () => {
    const exercise = exerciseOf(
      piece({ right: "(c4h^!~/2 c4') d4_ | {più_f} [c4,e4]w>' | c4w", left: 'R | R | R' }),
    );
    expect(exercise.events[0]).toMatchObject({ marks: ['marcato', 'fermata'], finger: 2, slur: 'start' });
    expect(exercise.events[1]).toMatchObject({ marks: ['staccato'], slur: 'end', tied: true });
    expect(exercise.events[3]).toMatchObject({ marks: ['accent', 'staccato'], dynamic: 'più f' });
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
    [{ right: 'c4w // e4h | c4w | c4w' }, 'as duas vozes não têm a mesma duração'],
    [{ right: '// c4w | c4w | c4w' }, 'separa duas vozes'],
    [{ right: 'c4e3 d4e3 e4h. | c4w | c4w' }, 'compasso 1'],
    [{ right: 'c4w | key=f# c4w | c4w' }, 'armaduras diferentes'],
    [{ right: 'c4w | c4h key=f# c4h | c4w' }, 'só muda no começo do compasso'],
    [{ right: '[c4~,e4]w | d4w | c4w' }, 'não chega à mesma nota'],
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

  it('reads chord symbols, spread over each bar, and cuts them with the passage', () => {
    const chords = 'C . Am7 | F7M G7(b9) | C';
    const exercise = exerciseOf(piece({ chords }));
    expect(exercise.printed.chords).toEqual([
      { tick: 0, symbol: 'C' },
      { tick: (16 * 2) / 3, symbol: 'Am7' },
      { tick: 16, symbol: 'F7M' },
      { tick: 24, symbol: 'G7(b9)' },
      { tick: 32, symbol: 'C' },
    ]);
    expect(excerptOf(exerciseOf(piece({ chords: 'C . . Am7 | . G7 | C' })), 2, 2)?.printed.chords).toEqual([
      { tick: 0, symbol: 'Am7' },
      { tick: 8, symbol: 'G7' },
    ]);
    expect(exerciseOf(piece()).printed.chords).toBeUndefined();
    expect(() => exerciseOf(piece({ chords: 'C | F' }))).toThrow(/cifras têm 2 compassos e a música, 3/);
    expect(() => exerciseOf(piece({ chords: 'C | H7 | C' }))).toThrow(/compasso 2: não entendi a cifra “H7”/);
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
    expect(bookProgress(readings, book.id).get('1')).toEqual({
      times: 2,
      first: 60,
      best: 90,
      lastAt: readings.map(r => r.createdAt).sort()[1],
    });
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

describe('the books of the app', () => {
  it('has the 82 studies of Czerny-Germer, all of them ready to draw and to check', () => {
    expect(includedBooks.map(b => [b.id, b.use, b.pieces.length])).toEqual([
      ['czerny-germer-1', 'warmup', 50],
      ['czerny-germer-2', 'warmup', 32],
    ]);
    for (const { id, title, composer, use, pieces } of includedBooks) {
      const book = { title, composer, use, pieces };
      expect(parseBook(JSON.stringify({ format: BOOK_FORMAT, version: 1, ...book })).pieces).toEqual(
        book.pieces,
      );
      expect(new Set(book.pieces.map(p => p.number)).size, id).toBe(book.pieces.length);
      for (const p of book.pieces)
        expect(targetsOf(exerciseOf(p)).length, `${id} ${p.number}`).toBeGreaterThan(10);
    }
  });
  it('gives way to the copy the student already had, and lends its id to a new one', async () => {
    const [part1, part2] = includedBooks;
    const old = { ...part1, id: 'antigo', title: part1.title.toUpperCase(), createdAt: '2026-12-26' };
    await db.readingBooks.put(old);
    expect(includedBeside([old])).toEqual([part2]);
    // The results of the old copy stay with it.
    expect((await importBook(file([piece()], part1.title))).book.id).toBe('antigo');
    expect((await importBook(file([piece()], part2.title))).book.id).toBe(part2.id);
  });
});
