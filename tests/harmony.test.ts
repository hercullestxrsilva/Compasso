import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { db } from '../src/db';
import {
  circleKeys,
  closed,
  degrees,
  dominantOf,
  harmonyKeys,
  minorTetrad,
  nameOf,
  roleOf,
  sharedTension,
  spell,
  substituteTo,
  symbolOf,
  tetrad,
  triad,
} from '../src/harmony/chords';
import {
  exerciseById,
  exercises,
  following,
  harmonyBook,
  HARMONY_BOOK,
  isDone,
  isHarmonyKey,
  levelOf,
  levels,
  nextIn,
  numberOf,
} from '../src/harmony/course';
import { drillRecipes, questionsOf, type DrillId } from '../src/harmony/drills';
import { ChordJudge, KEYBOARD, onKeyboard, reviewOf } from '../src/harmony/kit';
import { cardName } from '../src/harmony/level';
import { materials } from '../src/harmony/materials';
import { scoreRecipes } from '../src/harmony/recipes';
import { exerciseOf } from '../src/sightreading/book';
import { bookProgress, readingSchema } from '../src/sightreading/model';
import { keyName, midiOf, pitchName } from '../src/sightreading/music';
import { recordReading } from '../src/sightreading/store';

const drillIds = Object.keys(drillRecipes) as DrillId[];
const seeds = [1, 2, 3, 4, 5, 6];

describe('chords', () => {
  it('spells the chords of a key with its own signs', () => {
    expect(degrees.map(d => nameOf(triad('C', d)))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bm(♭5)']);
    expect(degrees.map(d => nameOf(tetrad('Eb', d)))).toEqual([
      'E♭7M',
      'Fm7',
      'Gm7',
      'A♭7M',
      'B♭7',
      'Cm7',
      'Dm7(♭5)',
    ]);
    expect(spell(tetrad('F#', 7))).toEqual(['Mi♯', 'Sol♯', 'Si', 'Ré♯']);
    expect(degrees.map(d => nameOf(minorTetrad('C', d)))).toEqual([
      'Am7',
      'Bm7(♭5)',
      'C7M',
      'Dm7',
      'E7',
      'F7M',
      'G♯°',
    ]);
    // Three of each function, less the subdominant, that has two.
    expect(degrees.map(roleOf).filter(r => r === 'subdominant')).toHaveLength(2);
  });

  it('finds the dominant that leads to a chord and its substitute, with the same third and seventh', () => {
    const two = tetrad('C', 2),
      one = tetrad('C', 1);
    expect([nameOf(dominantOf(two)), spell(dominantOf(two))]).toEqual(['A7', ['Lá', 'Dó♯', 'Mi', 'Sol']]);
    expect(nameOf(substituteTo(one))).toBe('D♭7');
    // As musicians write it: E7, and not F♭7; the notes that sound the same are told.
    expect(nameOf(substituteTo(tetrad('Eb', 1)))).toBe('E7');
    expect(sharedTension(tetrad('C', 5), substituteTo(one))).toBe('Si (o mesmo que Dó♭) e Fá');
    const guides = (notes: ReturnType<typeof closed>) =>
      [notes[1], notes[3]].map(p => midiOf(p) % 12).sort((a, b) => a - b);
    for (const key of harmonyKeys)
      expect(guides(closed(substituteTo(tetrad(key, 1)))), key).toEqual(guides(closed(tetrad(key, 5))));
  });
});

describe('course', () => {
  it('uses every score and every round once, with an address short enough to keep', () => {
    expect(exercises.map(e => e.id).sort()).toEqual([...Object.keys(scoreRecipes), ...drillIds].sort());
    expect(exercises.filter(e => e.kind === 'score').map(e => e.id)).toHaveLength(
      Object.keys(scoreRecipes).length,
    );
    const at = new Date().toISOString();
    for (const { id } of exercises)
      for (const key of harmonyKeys)
        expect(
          readingSchema.shape.piece.safeParse(numberOf(id, key)).success && at.length > 0,
          numberOf(id, key),
        ).toBe(true);
    expect(isHarmonyKey('Bb') && !isHarmonyKey('H') && !isHarmonyKey(undefined)).toBe(true);
    expect(exerciseById('nada')).toBeUndefined();
    expect(levels[levelOf('conchas')].id).toBe('dois-cinco-um');
  });

  it('explains every level in every key, with chords that fit the keyboard of the board', () => {
    for (const key of harmonyKeys)
      for (const { title, ideas, board } of levels) {
        expect(JSON.stringify(ideas(key)), title).not.toMatch(/undefined|NaN/);
        const cards = board(key).flatMap(g => g.cards);
        expect(cards.length, title).toBeGreaterThan(3);
        for (const card of cards) {
          const { notes } = card;
          const keys = notes.map(midiOf);
          expect(Math.max(...keys) - Math.min(...keys), `${title}: ${cardName(card)} em ${key}`).toBeLessThan(
            43,
          );
          expect(new Set(keys).size).toBe(keys.length);
        }
      }
  });

  it('writes every score in the twelve keys, for two hands that do not cross', () => {
    for (const exercise of exercises) {
      if (exercise.kind !== 'score') continue;
      for (const key of harmonyKeys) {
        const name = `${exercise.id} em ${key}`;
        const score = exerciseOf(harmonyBook(exercise, key).pieces[0]);
        expect(score.printed.chords?.length, name).toBeGreaterThan(0);
        const at = (hand: string, tick: number) =>
          score.events
            .filter(e => e.hand === hand && e.tick <= tick && e.tick + e.ticks > tick)
            .flatMap(e => e.pitches.map(midiOf));
        for (const tick of new Set(score.events.map(e => e.tick))) {
          const [right, left] = [at('right', tick), at('left', tick)];
          for (const keys of [right, left]) {
            if (!keys.length) continue;
            expect(Math.max(...keys) - Math.min(...keys), name).toBeLessThanOrEqual(12);
            expect(Math.min(...keys), name).toBeGreaterThanOrEqual(33);
            expect(Math.max(...keys), name).toBeLessThanOrEqual(84);
          }
          if (right.length && left.length)
            expect(Math.min(...right), `${name}, ${tick}`).toBeGreaterThan(Math.max(...left));
        }
      }
    }
  });

  it('puts notes of the written chord on its instant', () => {
    // In these, the lowest note of the left hand is the root.
    for (const id of [
      'campo-tetrades',
      'um-quatro-cinco',
      'conchas',
      'santos',
      'bossa',
      'baixo-andando',
    ] as const)
      for (const key of harmonyKeys) {
        const exercise = exerciseById(id)!;
        if (exercise.kind !== 'score') throw new Error(id);
        const score = exerciseOf(harmonyBook(exercise, key).pieces[0]);
        for (const { tick, symbol } of score.printed.chords!) {
          const low = score.events.find(e => e.hand === 'left' && e.tick === tick && e.pitches.length);
          if (!low) continue;
          const [, letter, sign] = /^([A-G])([#b]?)/.exec(symbol)!;
          const root =
            { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter]! + { '': 0, '#': 1, b: -1 }[sign]!;
          expect(midiOf(low.pitches[0]) % 12, `${id} em ${key}: ${symbol}`).toBe((root + 12) % 12);
        }
      }
  });

  it('goes on with the first exercise that is not sure in this key', () => {
    const reading = (id: string, score: number) =>
      readingSchema.parse({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        use: 'harmony',
        book: HARMONY_BOOK,
        piece: id,
        title: 'x',
        meter: '4/4',
        bars: 8,
        hands: 'both',
        mode: 'wait',
        input: 'screen',
        attempt: 1,
        seconds: 60,
        score,
      });
    const progress = bookProgress(
      [reading('campo-triades.C', 90), reading('nota-por-nota.C', 89)],
      HARMONY_BOOK,
    );
    expect(isDone(progress, 'campo-triades', 'C')).toBe(true);
    expect(isDone(progress, 'campo-triades', 'G')).toBe(false);
    expect(nextIn(levels[levelOf('graus')], progress, 'C').id).toBe('nota-por-nota');
    expect(nextIn(levels[levelOf('graus')], progress, 'G').id).toBe('campo-triades');
    expect(following('ouvido-triades')?.id).toBe('campo-tetrades');
    expect(following(exercises[exercises.length - 1].id)).toBeUndefined();
  });

  it('points only to safe addresses, and to levels that exist', () => {
    for (const { url, levels: list, title } of materials) {
      if (url) expect(new URL(url).protocol, title).toBe('https:');
      expect(
        list.every(id => levels.some(l => l.id === id)),
        title,
      ).toBe(true);
      expect(list.length, title).toBeGreaterThan(0);
    }
    // Every level has something to read.
    for (const { id } of levels)
      expect(
        materials.some(m => m.levels.includes(id)),
        id,
      ).toBe(true);
  });
});

describe('questions', () => {
  it('asks questions with one right option, and explains them, in every key', () => {
    for (const id of drillIds)
      for (const key of harmonyKeys)
        for (const seed of seeds) {
          const questions = questionsOf(id, key, seed),
            where = `${id} em ${key}`;
          expect(questions.length, where).toBeGreaterThanOrEqual(8);
          for (const question of questions) {
            expect(
              [question.prompt, question.about, question.explain, question.topic].join(' '),
              where,
            ).not.toMatch(/undefined|NaN|null/);
            if (question.kind === 'choose') {
              expect(question.answer, where).toBeGreaterThanOrEqual(0);
              expect(question.answer, where).toBeLessThan(question.options.length);
              expect(new Set(question.options).size, where).toBe(question.options.length);
              expect(question.options.length, where).toBeGreaterThan(1);
              if (question.melody) expect(exerciseOf(question.melody).events.length).toBeGreaterThan(4);
              if (question.circle) expect(question.options, where).toEqual(circleKeys.map(keyName));
            } else if (question.kind === 'notes') {
              expect(question.notes.length, where).toBeGreaterThan(0);
              for (const pitch of question.notes) {
                expect(Math.abs(pitch.alter), where).toBeLessThanOrEqual(2);
                expect(midiOf(pitch), where).toBeGreaterThanOrEqual(KEYBOARD[0]);
                expect(midiOf(pitch), where).toBeLessThanOrEqual(KEYBOARD[1]);
              }
            } else {
              expect(question.answers.length, where).toBeGreaterThan(0);
              for (const chord of question.answers)
                for (const pitch of onKeyboard(chord)) {
                  expect(midiOf(pitch), `${where}: ${nameOf(chord)}`).toBeGreaterThanOrEqual(KEYBOARD[0]);
                  expect(midiOf(pitch), `${where}: ${nameOf(chord)}`).toBeLessThanOrEqual(KEYBOARD[1]);
                }
            }
          }
        }
  });

  it('asks for a melody that only one of the three chords can hold', () => {
    for (const key of harmonyKeys)
      for (const seed of seeds)
        for (const question of questionsOf('qual-acorde', key, seed)) {
          if (question.kind !== 'choose') throw new Error('escolha');
          const notes = exerciseOf(question.melody!).events.filter(e => e.hand === 'right');
          const strong = [notes[0], notes[2]].map(e => midiOf(e.pitches[0]) % 12);
          const fits = [triad(key, 1), triad(key, 4), tetrad(key, 5)].filter(chord => {
            const keys = closed(chord).map(p => midiOf(p) % 12);
            return strong.every(n => keys.includes(n));
          });
          expect(fits.map(nameOf), key).toEqual([question.options[question.answer]]);
        }
  });

  it('repeats a round from its seed, and another seed brings another one', () => {
    expect(questionsOf('toque-tetrades', 'D', 7)).toEqual(questionsOf('toque-tetrades', 'D', 7));
    const prompts = (seed: number) =>
      questionsOf('toque-tetrades', 'D', seed)
        .map(q => q.prompt)
        .join();
    expect(new Set(seeds.map(prompts)).size).toBeGreaterThan(1);
  });

  it('checks a chord in any octave and order, and any of the answers', () => {
    const judge = new ChordJudge([tetrad('C', 6), tetrad('C', 3)]);
    // E and G are in Am7 and Em7; B belongs only to Em7.
    expect([judge.press(40), judge.press(79), judge.press(79 - 12)]).toEqual(['right', 'right', 'ignored']);
    expect(judge.open).toHaveLength(2);
    expect(judge.press(61)).toBe('wrong');
    expect(judge.press(59)).toBe('right');
    expect(judge.press(60)).toBe('wrong');
    expect(judge.missing.map(pitchName)).toEqual(['Ré']);
    expect(judge.press(62)).toBe('right');
    expect(judge.done && symbolOf(judge.done)).toBe('Em7');
    expect(judge.wrong).toBe(2);
    expect(judge.press(61)).toBe('ignored');
  });

  it('lists once what to review', () => {
    const questions = questionsOf('graus', 'C', 1);
    expect(
      reviewOf(
        questions,
        questions.map(() => true),
      ),
    ).toEqual([]);
    const review = reviewOf(
      questions,
      questions.map(() => false),
    );
    expect(new Set(review).size).toBe(review.length);
    expect(review.length).toBeGreaterThan(3);
  });
});

describe('results', () => {
  afterEach(async () => {
    await Promise.all(db.tables.map(table => table.clear()));
  });

  it('joins the exercises of a sitting in one study session', async () => {
    const at = new Date().toISOString();
    const result = {
      use: 'harmony',
      book: HARMONY_BOOK,
      meter: '4/4',
      bars: 8,
      hands: 'both',
      mode: 'wait',
      input: 'midi',
      attempt: 1,
    } as const;
    await recordReading(
      40,
      at,
      'both',
      { ...result, piece: 'graus.C', title: 'a', score: 80 },
      'Harmonia e jazz',
    );
    await recordReading(
      50,
      at,
      'both',
      { ...result, piece: 'conchas.C', title: 'b', score: 100 },
      'Harmonia e jazz',
    );
    const sessions = await db.sessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      title: 'Harmonia e jazz',
      activeSeconds: 90,
      note: '2 exercícios de harmonia, 90% em média',
    });
  });
});
