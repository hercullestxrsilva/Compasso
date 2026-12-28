import { describe, expect, it } from 'vitest';
import {
  borrowed,
  borrowedDegrees,
  circleKeys,
  closed,
  degreeRoot,
  harmonyKeys,
  inCircle,
  nameOf,
  relativeMinor,
  spell,
} from '../src/harmony/chords';
import {
  exerciseById,
  exercises,
  harmonyBook,
  HARMONY_BOOK,
  levels,
  numberIn,
  placeOfNumber,
  tracks,
} from '../src/harmony/course';
import { questionsOf } from '../src/harmony/drills';
import { upperTriads } from '../src/harmony/drills-jazz';
import { LineJudge, type Question } from '../src/harmony/kit';
import { materials } from '../src/harmony/materials';
import { dueReviews } from '../src/harmony/review';
import { intervalOf, modes, notesOf, scaleForms, scaleOn, type ScaleForm } from '../src/harmony/theory';
import { exerciseOf } from '../src/sightreading/book';
import { keyName, midiOf, pitchName, signatureOf } from '../src/sightreading/music';

const seeds = [1, 2, 3, 4];
const pc = (midi: number) => ((midi % 12) + 12) % 12;
const right = (q: Question) => (q.kind === 'choose' ? q.options[q.answer] : '');
const named = (form: ScaleForm, key: string, degree = 1) =>
  scaleOn(degreeRoot(key, degree), form).map(pitchName).join(' ');

describe('formulas', () => {
  it('reads degrees as letters and semitones', () => {
    expect(['1', 'b3', '#4', 'b7', '8', 'b9', '13'].map(intervalOf)).toEqual([
      [0, 0],
      [2, 3],
      [3, 6],
      [6, 10],
      [7, 12],
      [8, 13],
      [12, 21],
    ]);
  });

  it('spells scales with the right letters', () => {
    expect(named('harmonic', 'C', 6)).toBe('Lá Si Dó Ré Mi Fá Sol♯ Lá');
    expect(named('blues', 'C', 6)).toBe('Lá Dó Ré Ré♯ Mi Sol Lá');
    expect(named('lydian', 'Eb')).toBe('Mi♭ Fá Sol Lá Si♭ Dó Ré Mi♭');
    // The modes are the same seven notes of the major key, from each degree.
    for (const key of harmonyKeys) {
      const own = new Set([1, 2, 3, 4, 5, 6, 7].map(d => pitchName(degreeRoot(key, d))));
      modes.forEach((mode, i) =>
        expect(new Set(scaleOn(degreeRoot(key, i + 1), mode).map(pitchName)), `${mode} em ${key}`).toEqual(
          own,
        ),
      );
    }
    for (const [name, formula] of Object.values(scaleForms)) {
      const steps = formula.split(' ').map(d => intervalOf(d)[1]);
      expect(
        steps.every((n, i) => !i || n > steps[i - 1]),
        name,
      ).toBe(true);
    }
  });

  it('borrows chords from the minor key with the same tonic, as musicians write them', () => {
    expect(borrowedDegrees.map(d => nameOf(borrowed('C', d)))).toEqual([
      'Fm6',
      'E♭7M',
      'A♭7M',
      'B♭7',
      'Dm7(♭5)',
    ]);
    expect(nameOf(borrowed('Db', '♭VI'))).toBe('A7M');
    expect(spell(borrowed('C', 'IVm'))).toEqual(['Fá', 'Lá♭', 'Dó', 'Ré']);
  });
});

describe('circle of fifths', () => {
  it('goes up a fifth at each step, and comes back after twelve', () => {
    expect([...circleKeys].sort()).toEqual([...harmonyKeys].sort());
    for (const key of circleKeys) {
      const [here, next] = [key, inCircle(key, 1)].map(k => midiOf(degreeRoot(k, 1)));
      expect(pc(next - here), key).toBe(7);
      expect(inCircle(key, 12)).toBe(key);
      expect(inCircle(inCircle(key, 1), -1)).toBe(key);
    }
    // One more sharp, or one flat less, up to the bottom of the circle.
    expect(circleKeys.map(signatureOf)).toEqual([0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1]);
  });

  it('always asks about the key of the page and its neighbours', () => {
    for (const key of circleKeys)
      for (const seed of seeds) {
        const asked = questionsOf('ache-no-circulo', key, seed).map(right);
        expect(new Set(asked).size).toBe(8);
        expect(asked).toEqual(expect.arrayContaining([0, 1, -1].map(s => keyName(inCircle(key, s)))));
      }
  });

  it('answers with the signature, the relative, the fourth and the fifth of each key', () => {
    const byName = new Map(circleKeys.map(k => [keyName(k), k]));
    for (const key of circleKeys)
      for (const seed of seeds) {
        for (const q of questionsOf('relativo-maior', key, seed))
          expect(keyName(relativeMinor(byName.get(right(q))!))).toBe(q.prompt);
        for (const q of questionsOf('quarto-e-quinto', key, seed)) {
          const [, numeral, of] = /^(IV|V) de (.*)$/.exec(q.prompt)!;
          const [tonic, answer] = [byName.get(of)!, byName.get(right(q))!].map(k => midiOf(degreeRoot(k, 1)));
          expect(pc(answer - tonic), q.prompt).toBe(numeral === 'V' ? 7 : 5);
        }
        // Only the right option shares six of the seven keys of the piano.
        for (const q of questionsOf('tons-vizinhos', key, seed)) {
          if (q.kind !== 'choose') throw new Error('escolha');
          const keysOf = (name: string) =>
            [1, 2, 3, 4, 5, 6, 7].map(d => pc(midiOf(degreeRoot(byName.get(name)!, d))));
          const own = keysOf(q.prompt);
          expect(q.options.filter(o => keysOf(o).filter(n => own.includes(n)).length === 6)).toEqual([
            right(q),
          ]);
        }
      }
  });

  it('chains the dominants down to the fifth of the key', () => {
    const chain = questionsOf('sete-em-quintas', 'C', 1).map(q =>
      q.kind === 'play' ? nameOf(q.answers[0]) : '',
    );
    expect(chain).toEqual(['A♭7', 'D♭7', 'F♯7', 'B7', 'E7', 'A7', 'D7', 'G7']);
  });
});

describe('by ear', () => {
  it('plays what it asks for: the last sound of the question is the answer', () => {
    for (const key of harmonyKeys)
      for (const seed of seeds) {
        for (const q of questionsOf('toque-grau', key, seed)) {
          if (q.kind !== 'notes') throw new Error('notas');
          expect(q.sound!.at(-1)).toEqual(q.notes.map(midiOf));
        }
        for (const id of ['eco', 'frase-ouvido'] as const)
          for (const q of questionsOf(id, key, seed)) {
            if (q.kind !== 'notes') throw new Error('notas');
            expect(q.sound!.slice(-q.notes.length)).toEqual(q.notes.map(n => [midiOf(n)]));
          }
        // The bass that is asked for is the lowest note of each chord.
        for (const q of questionsOf('baixo-ouvido', key, seed)) {
          if (q.kind !== 'notes') throw new Error('notas');
          expect(q.sound!.map(chord => pc(Math.min(...chord)))).toEqual(q.notes.map(n => pc(midiOf(n))));
        }
        // The same tune in another key: every note moves by the same distance.
        for (const q of questionsOf('transpor-ouvido', key, seed)) {
          if (q.kind !== 'notes') throw new Error('notas');
          const heard = q.sound!.slice(-q.notes.length).map(([n]) => n);
          expect(new Set(q.notes.map((n, i) => pc(midiOf(n) - heard[i]))).size).toBe(1);
        }
        const ends = questionsOf('tonica-ouvido', key, seed);
        for (const q of ends)
          expect(pc(q.sound!.at(-1)![0]) === pc(midiOf(degreeRoot(key, 1)))).toBe(
            right(q).startsWith('Repousou'),
          );
        expect(ends.filter(q => right(q).startsWith('Repousou'))).toHaveLength(4);
      }
  });

  it('offers only one bridge between two keys', () => {
    for (const key of harmonyKeys)
      for (const q of questionsOf('acorde-pivo', key, 3))
        expect(q.explain).toMatch(/é o [IV]+ de .* e o [IV]+ de /);
  });

  it('checks a line in order, in any octave', () => {
    const judge = new LineJudge(notesOf({ step: 35, alter: 0 }, '1 3 1'));
    expect(judge.press(64)).toBe('wrong');
    expect([judge.press(48), judge.press(76)]).toEqual(['right', 'right']);
    expect([judge.names, judge.missing.map(pitchName), judge.done]).toEqual([['Dó', 'Mi'], ['Dó'], false]);
    expect(judge.press(60)).toBe('right');
    expect([judge.done, judge.press(60), judge.wrong]).toEqual([true, 'ignored', 1]);
  });
});

describe('jazz', () => {
  it('names the colours that an upper triad really brings', () => {
    const wanted = { dom7s11: ['9', '#11', '13'], dom13b9: ['13', 'b9', '3'], dom7alt: ['b13', '1', '#9'] };
    const five = { step: 32, alter: 0 };
    for (const { quality, root } of upperTriads) {
      const triadNotes = closed({ root: notesOf(five, root)[0], quality: 'major' }).map(p => pc(midiOf(p)));
      const colours = notesOf(five, wanted[quality].join(' ')).map(p => pc(midiOf(p)));
      expect(triadNotes.sort(), quality).toEqual(colours.sort());
    }
  });

  it('reaches the third of each chord on the beat, by a semitone', () => {
    for (const id of ['notas-alvo', 'cerco'] as const)
      for (const key of harmonyKeys) {
        const exercise = exerciseById(id)!;
        if (exercise.kind !== 'score') throw new Error(id);
        const line = exerciseOf(harmonyBook(exercise, key).pieces[0]).events.filter(e => e.hand === 'right');
        const bar = line[0].ticks * 4;
        for (const [turn, start] of [0, 4].entries())
          [2, 5, 1].forEach((degree, i) => {
            const at = line.findIndex(e => e.tick === (start + i) * bar);
            const note = midiOf(line[at].pitches[0]);
            expect(pc(note), `${id} em ${key}`).toBe(pc(midiOf(degreeRoot(key, degree + 2))));
            if (i)
              expect(Math.abs(note - midiOf(line[at - 1].pitches[0])), `${id} em ${key}, ${turn}`).toBe(1);
          });
      }
  });
});

describe('paths and review', () => {
  it('numbers the levels inside each track, all of them with something to do', () => {
    expect(new Set(levels.map(l => l.id)).size).toBe(levels.length);
    for (const [track] of tracks) {
      const mine = levels.flatMap((l, n) => (l.track === track ? [numberIn(n)] : []));
      expect(mine, track).toEqual(mine.map((_, i) => i + 1));
      expect(mine.length, track).toBeGreaterThan(1);
    }
    expect(levels.every(l => l.exercises.length > 2)).toBe(true);
    expect(new Set(exercises.map(e => e.id)).size).toBe(exercises.length);
  });

  it('finds the exercise and the key of a result, and forgets the ones that are gone', () => {
    expect(placeOfNumber('graus.Bb')).toMatchObject({ exercise: { id: 'graus' }, key: 'Bb' });
    expect(placeOfNumber('antigo.Bb')).toBeNull();
    expect(placeOfNumber('graus.H')).toBeNull();
    expect(placeOfNumber('graus')).toBeNull();
  });

  it('brings an exercise back later after each good day, and tomorrow after a bad one', () => {
    const now = new Date(2026, 11, 27, 8).getTime();
    const on = (piece: string, daysAgo: number, score: number, hour = 20) => ({
      book: HARMONY_BOOK,
      piece,
      score,
      createdAt: new Date(2026, 11, 27 - daysAgo, hour).toISOString(),
    });
    const due = (...list: ReturnType<typeof on>[]) => dueReviews(list, HARMONY_BOOK, now);
    // Last night, for the first time: this morning.
    expect(due(on('graus.C', 1, 100))).toEqual([{ piece: 'graus.C', late: 0 }]);
    // Two good days in a row wait three days; a third one, seven.
    expect(due(on('graus.C', 4, 100), on('graus.C', 2, 95))).toEqual([]);
    expect(due(on('graus.C', 5, 100), on('graus.C', 3, 95))).toHaveLength(1);
    expect(due(on('graus.C', 9, 90), on('graus.C', 7, 90), on('graus.C', 5, 90))).toEqual([]);
    // A weak one starts again; twice on the same day counts once.
    expect(due(on('graus.C', 5, 100), on('graus.C', 3, 100), on('graus.C', 1, 60))).toHaveLength(1);
    expect(due(on('graus.C', 2, 100, 9), on('graus.C', 2, 100, 10))).toEqual([{ piece: 'graus.C', late: 1 }]);
    // Today is done, other books do not count, and the most delayed comes first.
    expect(due(on('graus.C', 0, 50, 7))).toEqual([]);
    expect(dueReviews([{ ...on('graus.C', 9, 50), book: 'outro' }], HARMONY_BOOK, now)).toEqual([]);
    expect(due(on('graus.C', 2, 50), on('graus.G', 6, 50)).map(d => d.piece)).toEqual(['graus.G', 'graus.C']);
  });
});

describe('sources', () => {
  it('keeps the author, and what the licence allows, of every source that was read', () => {
    const checked = materials.filter(m => m.licence);
    expect(checked.length).toBeGreaterThan(20);
    for (const { title, by, url, licence } of checked) {
      expect(by.length > 0 && !!url, title).toBe(true);
      expect(licence!.checked, title).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (/NC/.test(licence!.name)) expect(licence!.commercial, title).toBe(false);
      if (/ND/.test(licence!.name)) expect(licence!.adapt, title).toBe(false);
    }
    expect(new Set(materials.map(m => m.title)).size).toBe(materials.length);
  });
});
