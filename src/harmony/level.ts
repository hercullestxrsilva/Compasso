import { midiOf, pitchName, type Pitch } from '../sightreading/music';
import {
  closed,
  degreeRoot,
  nameOf,
  numeralOf,
  qualityName,
  roleOf,
  tetrad,
  triad,
  type Chord,
  type Degree,
  type Role,
} from './chords';
import type { DrillId } from './drills';
import type { ScoreId } from './recipes';

// What a level of Harmonia is made of.

export type ExerciseId = ScoreId | DrillId;
interface Common {
  title: string;
  /** What to do, in a sentence or two. */
  how: string;
}
export interface ScoreExercise extends Common {
  id: ScoreId;
  kind: 'score';
}
export interface DrillExercise extends Common {
  id: DrillId;
  /**
   * play: chords or notes on the keyboard. echo: the same, by ear. choose: one of the options. listen: the same,
   * by ear. circle: on the circle of fifths.
   */
  kind: 'play' | 'echo' | 'choose' | 'listen' | 'circle';
}
export type Exercise = ScoreExercise | DrillExercise;

/** A chord of the board: where it is on the keyboard and what it does. */
export interface ChordCard {
  /** "IIm7", or the bar of a blues. */
  label: string;
  chord: Chord;
  notes: Pitch[];
  role?: Role;
}
/** Notes that are not a chord: a scale, an interval, a degree. */
export interface NotesCard {
  label: string;
  name: string;
  /** What it is, after the name. */
  about: string;
  notes: Pitch[];
  /** Heard one by one, and not together. */
  line?: boolean;
  role?: Role;
}
export type Card = ChordCard | NotesCard;
export interface Group {
  title?: string;
  /** Four cards a line, as the bars of a blues. */
  grid?: boolean;
  cards: Card[];
}
/** The paths of the section; each one has its own levels, from 1. */
export const tracks = [
  ['fundamentos', 'Fundamentos'],
  ['circulo', 'Círculo das quintas'],
  ['harmonia', 'Harmonia'],
  ['ouvido', 'De ouvido'],
  ['jazz', 'Jazz'],
] as const;
export type TrackId = (typeof tracks)[number][0];
export interface Level {
  id: string;
  track: TrackId;
  title: string;
  goal: string;
  /** The circle of fifths comes before the board. */
  circle?: boolean;
  /** What to know, in the chosen key: a name and one or two sentences. */
  ideas: (key: string) => readonly (readonly [name: string, text: string])[];
  board: (key: string) => Group[];
  exercises: readonly Exercise[];
}

export const three = (key: string, degree: Degree) => nameOf(triad(key, degree));
export const four = (key: string, degree: Degree) => nameOf(tetrad(key, degree));
export const noteOf = (key: string, degree: Degree) => pitchName(degreeRoot(key, degree));

export const fieldCard =
  (key: string, chordOn: (key: string, degree: Degree) => Chord) =>
  (degree: Degree): ChordCard => {
    const chord = chordOn(key, degree);
    return { label: numeralOf(degree, chord), chord, notes: closed(chord), role: roleOf(degree) };
  };
/** What a card shows in large letters, and what it says about itself. */
export const cardName = (card: Card) => ('chord' in card ? nameOf(card.chord) : card.name);
export const cardAbout = (card: Card) => ('chord' in card ? qualityName(card.chord) : card.about);
/** The keys as they are heard: together, or one after the other. */
export const cardSound = (card: Card) => {
  const keys = card.notes.map(midiOf);
  return 'line' in card && card.line ? keys.map(key => [key]) : [keys];
};
