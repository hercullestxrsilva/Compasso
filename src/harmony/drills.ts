import type { BookPiece } from '../sightreading/book';
import { randomFrom } from '../sightreading/generator';
import { keyName, midiOf, pitchName, type Pitch } from '../sightreading/music';
import {
  above,
  closed,
  degrees,
  dominantOf,
  harmonyKeys,
  minorTetrad,
  nameOf,
  near,
  numeralOf,
  numerals,
  qualityName,
  degreeRoot,
  relativeMinor,
  roleNames,
  roleOf,
  scaleNote,
  seventhOn,
  spell,
  sharedTension,
  substituteTo,
  tetrad,
  triad,
  type Chord,
  type Degree,
  type Quality,
  type Role,
} from './chords';
import { pieceOf } from './score';
import { blues, bluesDegrees } from './scores';

/** The two octaves of the on-screen keyboard, and where a chord goes in them. */
export const KEYBOARD = [60, 83] as const;
export const onKeyboard = (chord: Chord) => closed(chord, 65.5);

/** Questions of a round. */
export const ROUND = 8;

interface Common {
  /** What is asked, in large letters, and the line under it. */
  prompt: string;
  about: string;
  /** Said once the answer is right, or after a mistake. */
  explain: string;
  /** Short name of the subject, for the list of what to go over again. */
  topic: string;
}
/** The chord is played: any of these answers, in any octave and any order of notes. */
export interface PlayQuestion extends Common {
  kind: 'play';
  answers: Chord[];
}
export interface ChooseQuestion extends Common {
  kind: 'choose';
  options: string[];
  /** Index of the right option. */
  answer: number;
  /** Heard when the question opens, one chord after the other. */
  sound?: number[][];
  /** A bar of melody to look at. */
  melody?: BookPiece;
}
export type Question = PlayQuestion | ChooseQuestion;

type Rng = () => number;
const pick = <T>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)];
function shuffle<T>(rng: Rng, list: readonly T[]) {
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}
/** A round that goes through the whole list before it repeats, and never asks the same twice in a row. */
export function roundOf<T>(rng: Rng, list: readonly T[], size = ROUND) {
  const round: T[] = [];
  while (round.length < size) {
    const next = shuffle(rng, list);
    if (next.length > 1 && next[0] === round[round.length - 1]) next.push(next.shift()!);
    round.push(...next);
  }
  return round.slice(0, size);
}

const joined = (chord: Chord) => spell(chord).join(' – ');
/** "Dm7: Ré – Fá – Lá – Dó." */
const told = (chord: Chord) => `${nameOf(chord)}: ${joined(chord)}.`;
const keysOf = (chord: Chord) => closed(chord).map(midiOf);
const playChord = (chord: Chord, about: string): PlayQuestion => ({
  kind: 'play',
  prompt: nameOf(chord),
  about,
  answers: [chord],
  explain: told(chord),
  topic: nameOf(chord),
});
const choose = (
  question: Omit<ChooseQuestion, 'kind' | 'options' | 'answer'>,
  options: string[],
  right: string,
): ChooseQuestion => ({ kind: 'choose', ...question, options, answer: options.indexOf(right) });

const fieldOf = (key: string, chordOn: (key: string, degree: Degree) => Chord) =>
  degrees.map(degree => ({ degree, chord: chordOn(key, degree) }));

/** The notes one by one and then the chord, as a teacher plays it. */
const broken = (chord: Chord) => {
  const keys = keysOf(chord);
  return [...keys.map(key => [key]), keys];
};
function byEar(key: string, rng: Rng, kinds: Quality[], about: string) {
  const options = kinds.map(quality => qualityName({ root: degreeRoot(key, 1), quality }));
  return roundOf(rng, kinds).map(quality => {
    // Any root: what is being heard is the kind of chord, not a place in the key.
    const chord: Chord = { root: degreeRoot(key, pick(rng, [1, 2, 3, 4, 5, 6])), quality };
    return choose(
      {
        prompt: 'Que acorde é este?',
        about,
        sound: broken(chord),
        explain: `Era ${nameOf(chord)}, ${qualityName(chord)}: ${joined(chord)}.`,
        topic: qualityName(chord),
      },
      options,
      qualityName(chord),
    );
  });
}

const roleText: Record<Role, string> = {
  tonic: 'repouso',
  subdominant: 'movimento',
  dominant: 'tensão',
};

/** A bar of melody whose strong notes fit only one of the chords. */
function melodyFor(key: string, rng: Rng, chord: Chord, others: Chord[]) {
  const tonic = near(degreeRoot(key, 1), 65.5);
  const scale = Array.from({ length: 9 }, (_, i) => scaleNote(key, tonic, i));
  const has = (c: Chord, note: Pitch) => closed(c).some(p => midiOf(p) % 12 === midiOf(note) % 12);
  const fits = scale.map((note, i) => ({ note, i })).filter(({ note }) => has(chord, note));
  for (;;) {
    const first = pick(rng, fits),
      strong = pick(
        rng,
        fits.filter(f => f !== first && Math.abs(f.i - first.i) <= 4),
      );
    if (!strong || others.some(c => has(c, first.note) && has(c, strong.note))) continue;
    // The note between them walks by step towards the strong one; the last one goes on beside it.
    const way = Math.sign(strong.i - first.i);
    const middle = scale[strong.i - way],
      after = scale[strong.i + way] ?? scale[strong.i - way];
    const line = [first.note, middle, strong.note, after];
    return { line, strong: [first.note, strong.note] };
  }
}

export const drillRecipes = {
  // 1
  'toque-triades': (key, rng) =>
    roundOf(rng, fieldOf(key, triad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(key)}`),
    ),
  graus: (key, rng) =>
    roundOf(rng, fieldOf(key, triad)).map(({ degree, chord }) =>
      choose(
        {
          prompt: nameOf(chord),
          about: `Em ${keyName(key)}, que grau é este?`,
          explain: `${nameOf(chord)} é o ${numerals[degree - 1]}: ${pitchName(chord.root)} é a ${degree}ª nota da escala.`,
          topic: `${nameOf(chord)} = ${numerals[degree - 1]}`,
        },
        [...numerals],
        numerals[degree - 1],
      ),
    ),
  'ouvido-triades': (key, rng) =>
    byEar(
      key,
      rng,
      ['major', 'minor', 'diminished'],
      'O maior soa aberto; o menor, mais escuro; o diminuto, tenso.',
    ),
  // 2
  'toque-tetrades': (key, rng) =>
    roundOf(rng, fieldOf(key, tetrad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(key)}`),
    ),
  'ouvido-tetrades': (key, rng) =>
    byEar(
      key,
      rng,
      ['maj7', 'dom7', 'min7', 'half'],
      'Primeiro decida se a terça é maior ou menor; depois ouça a sétima.',
    ),
  // 3
  funcoes: (key, rng) =>
    roundOf(rng, fieldOf(key, tetrad)).map(({ degree, chord }) => {
      const role = roleOf(degree);
      return choose(
        {
          prompt: nameOf(chord),
          about: `O que este acorde faz em ${keyName(key)}?`,
          explain: `${nameOf(chord)} é o ${numerals[degree - 1]}: ${roleNames[role].toLowerCase()}, ${roleText[role]}.`,
          topic: `${nameOf(chord)} = ${roleNames[role].toLowerCase()}`,
        },
        Object.values(roleNames),
        roleNames[role],
      );
    }),
  trocas: (key, rng) => {
    const field = fieldOf(key, tetrad);
    return roundOf(rng, field).map(({ degree, chord }): PlayQuestion => {
      const role = roleOf(degree),
        answers = field.filter(f => f.degree !== degree && roleOf(f.degree) === role).map(f => f.chord);
      return {
        kind: 'play',
        prompt: `No lugar de ${nameOf(chord)}`,
        about: `Toque outro acorde de ${keyName(key)} com a mesma função (${roleNames[role].toLowerCase()})`,
        answers,
        explain: `No lugar de ${nameOf(chord)} serve ${answers.map(a => `${nameOf(a)} (${joined(a)})`).join(' ou ')}.`,
        topic: `troca de ${nameOf(chord)}`,
      };
    });
  },
  // 4
  'toque-dois-cinco': (key, rng) => {
    const at = harmonyKeys.indexOf(key),
      count = harmonyKeys.length;
    // The key of the page and two of its neighbours in the circle of fifths.
    const keys = [
      key,
      ...shuffle(rng, [harmonyKeys[(at + 1) % count], harmonyKeys[(at + count - 1) % count]]),
    ];
    return keys.flatMap(k =>
      ([2, 5, 1] as Degree[]).map((degree): PlayQuestion => {
        const chord = tetrad(k, degree);
        return {
          ...playChord(chord, `II–V–I de ${keyName(k)}`),
          prompt: numeralOf(degree, chord),
          topic: `${numeralOf(degree, chord)} de ${keyName(k)} (${nameOf(chord)})`,
        };
      }),
    );
  },
  // 5
  'nota-acorde': (key, rng) => {
    const field = fieldOf(key, triad).filter(f => f.degree < 7);
    return roundOf(rng, degrees).map((degree): PlayQuestion => {
      const note = degreeRoot(key, degree);
      const answers = field.map(f => f.chord).filter(c => spell(c).includes(pitchName(note)));
      return {
        kind: 'play',
        prompt: pitchName(note),
        about: `A melodia parou nesta nota. Toque uma tríade de ${keyName(key)} que tenha ${pitchName(note)}`,
        answers,
        explain: `Servem ${answers.map(a => `${nameOf(a)} (${joined(a)})`).join(', ')}.`,
        topic: `acordes com ${pitchName(note)}`,
      };
    });
  },
  'qual-acorde': (key, rng) => {
    const options = [triad(key, 1), triad(key, 4), tetrad(key, 5)];
    return roundOf(rng, options).map(chord => {
      const { line, strong } = melodyFor(
        key,
        rng,
        chord,
        options.filter(c => c !== chord),
      );
      const melody = pieceOf(
        { right: [line.map(note => [[note], 'q'])], left: [[[[], 'w']]], chords: [] },
        key,
        'compasso',
        'Compasso de melodia',
      );
      const names = [...new Set(strong.map(pitchName))].join(' e ');
      return choose(
        {
          prompt: 'Que acorde combina?',
          about: 'Olhe as notas dos tempos 1 e 3: são elas que decidem.',
          melody,
          explain: `Nos tempos 1 e 3 estão ${names}, notas de ${nameOf(chord)} (${joined(chord)}).`,
          topic: `melodia sobre ${nameOf(chord)}`,
        },
        options.map(nameOf),
        nameOf(chord),
      );
    });
  },
  // 7
  'mapa-blues': (key, rng) => {
    const bars = blues(key),
      options = [...new Set([1, 4, 5].map(degree => nameOf(seventhOn(key, degree as Degree))))];
    // Every bar, but the ones that decide the form come first.
    const wanted = [...shuffle(rng, [2, 5, 7, 9, 10, 12]), ...shuffle(rng, [1, 3, 4, 6, 8, 11])].slice(
      0,
      ROUND,
    );
    return shuffle(rng, wanted).map(bar => {
      const chord = bars[bar - 1];
      const line = Math.ceil(bar / 4);
      return choose(
        {
          prompt: `Compasso ${bar}`,
          about: `Blues de 12 compassos em ${pitchName(degreeRoot(key, 1))}: que acorde toca aqui?`,
          explain: `${line}ª linha: ${bars
            .slice(line * 4 - 4, line * 4)
            .map(nameOf)
            .join(' | ')}. O compasso ${bar} é o ${numerals[bluesDegrees[bar - 1] - 1]}7.`,
          topic: `compasso ${bar} do blues`,
        },
        options,
        nameOf(chord),
      );
    });
  },
  'toque-dominantes': (key, rng) =>
    roundOf(rng, [1, 4, 5, 2, 6] as Degree[]).map(degree => {
      const chord = seventhOn(key, degree);
      return playChord(chord, `Acorde de sétima sobre ${pitchName(chord.root)}: tríade maior e sétima menor`);
    }),
  // 8
  'toque-menor': (key, rng) =>
    roundOf(rng, fieldOf(key, minorTetrad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(relativeMinor(key))}`),
    ),
  'de-quem-e': (key, rng) => {
    const pool = [2, 5, 1].map(degree => tetrad(key, degree as Degree));
    return roundOf(rng, pool).map(chord => {
      const keys = closed(chord, 60);
      const notes = [...keys.slice(1), above(keys[0], [8, 14])];
      return choose(
        {
          prompt: notes.map(pitchName).join(' – '),
          about: 'Posição sem a tônica: terça, quinta, sétima e nona. De qual acorde?',
          sound: [notes.map(midiOf)],
          explain: `A tônica fica no baixo: ${pitchName(chord.root)}. ${notes.map(pitchName).join(' – ')} é ${nameOf(chord)} com nona.`,
          topic: `${nameOf(chord)} sem a tônica`,
        },
        pool.map(nameOf),
        nameOf(chord),
      );
    });
  },
  // 9
  'dominante-de': (key, rng) =>
    roundOf(rng, [2, 3, 4, 5, 6] as Degree[]).map((degree): PlayQuestion => {
      const target = tetrad(key, degree),
        chord = dominantOf(target);
      return {
        kind: 'play',
        prompt: `? → ${nameOf(target)}`,
        about: `Toque o dominante de ${nameOf(target)}: uma quinta acima dele, com sétima menor`,
        answers: [chord],
        explain: `${nameOf(chord)} leva a ${nameOf(target)}. ${told(chord)}`,
        topic: `dominante de ${nameOf(target)}`,
      };
    }),
  'qual-substituto': (key, rng) =>
    roundOf(rng, [1, 2, 4, 5, 6] as Degree[]).map(degree => {
      const target = tetrad(key, degree),
        five = dominantOf(target),
        sub = substituteTo(target);
      // A tone, a fourth and a fifth above it: neighbours that look possible.
      const others = (
        [
          [1, 2],
          [3, 5],
          [4, 7],
        ] as const
      ).map((interval): Chord => ({
        root: above(five.root, interval),
        quality: 'dom7',
      }));
      const options = shuffle(rng, [sub, ...others].map(nameOf));
      return choose(
        {
          prompt: `${nameOf(five)} → ${nameOf(target)}`,
          about: `Que acorde substitui ${nameOf(five)} (SubV7)?`,
          explain: `${nameOf(sub)} fica meio tom acima de ${nameOf(target)} e tem as mesmas duas notas de tensão: ${sharedTension(five, sub)}.`,
          topic: `SubV7 de ${nameOf(five)}`,
        },
        options,
        nameOf(sub),
      );
    }),
} satisfies Record<string, (key: string, rng: Rng) => Question[]>;
export type DrillId = keyof typeof drillRecipes;
export const questionsOf = (id: DrillId, key: string, seed: number): Question[] =>
  drillRecipes[id](key, randomFrom(seed));

/**
 * Checks a chord note by note, in any octave and any order: each key has to belong to one of the answers together
 * with the ones before it.
 */
export class ChordJudge {
  /** Notes of the chord already played, by their place in the octave. */
  readonly held = new Set<number>();
  /** The answer that was completed. */
  done: Chord | null = null;
  wrong = 0;
  private readonly answers: { chord: Chord; keys: ReadonlySet<number> }[];
  constructor(answers: readonly Chord[]) {
    this.answers = answers.map(chord => ({ chord, keys: new Set(closed(chord).map(p => midiOf(p) % 12)) }));
  }
  /** Answers that still agree with everything played so far. */
  get open() {
    return this.answers.filter(({ keys }) => [...this.held].every(key => keys.has(key)));
  }
  press(midi: number): 'right' | 'wrong' | 'ignored' {
    const key = midi % 12;
    if (this.done || this.held.has(key)) return 'ignored';
    if (!this.open.some(({ keys }) => keys.has(key))) {
      this.wrong++;
      return 'wrong';
    }
    this.held.add(key);
    this.done = this.open.find(({ keys }) => keys.size === this.held.size)?.chord ?? null;
    return 'right';
  }
  /** Notes still missing in the first answer that agrees. */
  get missing() {
    const { chord } = this.open[0];
    return onKeyboard(chord).filter(p => !this.held.has(midiOf(p) % 12));
  }
}

/** What to go over again: the subjects that were not right at once, each one time. */
export const reviewOf = (questions: readonly Question[], right: readonly boolean[]) => [
  ...new Set(questions.filter((_, i) => !right[i]).map(q => q.topic)),
];
