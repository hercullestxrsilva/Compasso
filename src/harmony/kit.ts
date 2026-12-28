import type { BookPiece } from '../sightreading/book';
import { midiOf, pitchName, type Pitch } from '../sightreading/music';
import {
  closed,
  degreeRoot,
  degrees,
  nameOf,
  near,
  qualityName,
  scaleNote,
  spell,
  type Chord,
  type Degree,
  type Quality,
} from './chords';

// What the questions of Harmonia are made of: their kinds, the draws, and the judges of what is played.

/** The two octaves of the on-screen keyboard, and where a chord goes in them. */
export const KEYBOARD = [60, 83] as const;
/** The highest colours of a large chord go down an octave, to stay on it. */
export const onKeyboard = (chord: Chord) =>
  closed(chord, 65.5).map(p => (midiOf(p) > KEYBOARD[1] ? { ...p, step: p.step - 7 } : p));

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
  /** Heard when the question opens: keys that sound together, one group after the other (none = silence). */
  sound?: number[][];
  /** Seconds of each group, when it is not the usual. */
  pace?: number;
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
  /** A bar of melody to look at. */
  melody?: BookPiece;
  /** Answered on the circle of fifths, with or without the names of the keys. The options are its twelve keys. */
  circle?: 'names' | 'blank';
}
/** Notes played one after the other, in this order and in any octave. */
export interface NotesQuestion extends Common {
  kind: 'notes';
  notes: Pitch[];
}
export type Question = PlayQuestion | ChooseQuestion | NotesQuestion;

export type Rng = () => number;
/** A round of questions in a key, from a draw that can be repeated. */
export type Recipe = (key: string, rng: Rng) => Question[];
export const pick = <T>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)];
export function shuffle<T>(rng: Rng, list: readonly T[]) {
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

export const joined = (chord: Chord) => spell(chord).join(' – ');
/** "Dm7: Ré – Fá – Lá – Dó." */
export const told = (chord: Chord) => `${nameOf(chord)}: ${joined(chord)}.`;
export const keysOf = (chord: Chord) => closed(chord).map(midiOf);
export const playChord = (chord: Chord, about: string): PlayQuestion => ({
  kind: 'play',
  prompt: nameOf(chord),
  about,
  answers: [chord],
  explain: told(chord),
  topic: nameOf(chord),
});
export const choose = (
  question: Omit<ChooseQuestion, 'kind' | 'options' | 'answer'>,
  options: string[],
  right: string,
): ChooseQuestion => ({ kind: 'choose', ...question, options, answer: options.indexOf(right) });

export const fieldOf = (key: string, chordOn: (key: string, degree: Degree) => Chord) =>
  degrees.map(degree => ({ degree, chord: chordOn(key, degree) }));

/** The notes one by one and then the chord, as a teacher plays it. */
export const broken = (chord: Chord) => {
  const keys = keysOf(chord);
  return [...keys.map(key => [key]), keys];
};
export function byEar(key: string, rng: Rng, kinds: Quality[], about: string) {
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

/** A bar of melody whose strong notes fit only one of the chords. */
export function melodyFor(key: string, rng: Rng, chord: Chord, others: Chord[]) {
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
  /** Notes of the chord that are already right, as they are written in it. */
  get names() {
    return onKeyboard(this.done ?? this.open[0].chord)
      .filter(p => this.held.has(midiOf(p) % 12))
      .map(pitchName);
  }
  /** Notes still missing in the first answer that agrees. */
  get missing() {
    const { chord } = this.open[0];
    return onKeyboard(chord).filter(p => !this.held.has(midiOf(p) % 12));
  }
}

/** Checks notes that come one after the other: the next one, in any octave. */
export class LineJudge {
  wrong = 0;
  private at = 0;
  constructor(private readonly notes: readonly Pitch[]) {}
  get done() {
    return this.at === this.notes.length;
  }
  press(midi: number): 'right' | 'wrong' | 'ignored' {
    if (this.done) return 'ignored';
    if (midi % 12 !== midiOf(this.notes[this.at]) % 12) {
      this.wrong++;
      return 'wrong';
    }
    this.at++;
    return 'right';
  }
  get names() {
    return this.notes.slice(0, this.at).map(pitchName);
  }
  /** Only the next one: the others are still to be heard. */
  get missing() {
    return this.notes.slice(this.at, this.at + 1);
  }
}

/** What to go over again: the subjects that were not right at once, each one time. */
export const reviewOf = (questions: readonly Question[], right: readonly boolean[]) => [
  ...new Set(questions.filter((_, i) => !right[i]).map(q => q.topic)),
];
