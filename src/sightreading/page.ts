import type { Clef, Exercise, Measure, PrintedExercise, ReadingHand } from './generator';
import { meters } from './levels';
import { letterOf, midiOf, signatureAlter, type Pitch } from './music';

/** Bars of an exercise, generated or from a book. */
export function measuresOf(exercise: Exercise): Measure[] {
  if (exercise.printed) return exercise.printed.measures;
  const { bar } = meters[exercise.meter];
  return Array.from({ length: exercise.bars }, (_, i) => ({
    tick: i * bar,
    ticks: bar,
    meter: exercise.meter,
  }));
}

/** Slower than this, the clicks are too far apart to keep time: the metronome counts what is inside them. */
const slowest = (beat: number) => (beat >= 8 ? 60 : beat === 6 ? 40 : beat === 4 ? 30 : 0);
/** The pulse to count at `bpm` of the figure that the book asks for, and its own tempo. */
export function pulseAt({ printed }: PrintedExercise, bpm: number) {
  let { beat } = printed;
  const compound = printed.measures[0].meter.endsWith('/8');
  while (bpm < slowest(beat)) {
    const inside = beat === 12 && compound ? 6 : beat >= 8 ? 4 : 2;
    bpm = (bpm * beat) / inside;
    beat = inside;
  }
  return { beat, bpm };
}

/** How the metronome counts the page, by default with the figure of its own tempo. Ticks are sixteenths. */
export function pulseOf(exercise: Exercise, counted?: number) {
  const measures = measuresOf(exercise),
    last = measures[measures.length - 1],
    ticks = last.tick + last.ticks,
    bar = measures[0].ticks;
  const beat = counted ?? (exercise.printed ? exercise.printed.beat : meters[exercise.meter].beat);
  return {
    /** Length of a beat, and beats in the first bar and in the whole page. */
    beat,
    perBar: bar / beat,
    beats: ticks / beat,
    ticks,
    /** False when the meter changes: the first beat of a bar can no longer be counted from the start. */
    regular: ticks % bar === 0 && measures.every(m => (m.tick - (m.into ?? 0)) % bar === 0),
  };
}

/** Signs beside the clef of a printed piece at an instant. */
export const signatureAt = (exercise: Exercise, tick: number): Pitch[] =>
  exercise.printed?.measures.reduce(
    (now, m) => (m.tick <= tick && m.signature ? m.signature : now),
    exercise.printed.signature,
  ) ?? [];
/** What the signs beside the clef do to a letter: 1 (sharp), -1 (flat) or 0. */
export const clefAlter = (exercise: Exercise, step: number, tick = 0) =>
  exercise.printed
    ? (signatureAt(exercise, tick).find(s => letterOf(s.step) === letterOf(step))?.alter ?? 0)
    : signatureAlter(exercise.key, step);
/** Clef of a staff at an instant. */
export function clefAt(exercise: Exercise, hand: ReadingHand, tick: number): Clef {
  if (!exercise.printed) return hand === 'right' ? 'treble' : 'bass';
  const { clefs, clefChanges } = exercise.printed;
  return clefChanges.reduce((now, c) => (c.hand === hand && c.tick <= tick ? c.clef : now), clefs[hand]);
}

/** Where a tied note comes from: the event of the same hand that ends when this one starts, with its pitch. */
export function tieSource(exercise: Exercise, index: number, pitch: Pitch) {
  const { hand, tick, part } = exercise.events[index];
  let found: { index: number; pitch: number } | null = null;
  for (let i = index - 1; i >= 0; i--) {
    const event = exercise.events[i];
    if (event.hand !== hand || Math.abs(event.tick + event.ticks - tick) > 0.01) continue;
    const at = event.pitches.findIndex(p => midiOf(p) === midiOf(pitch));
    if (at < 0) continue;
    if ((event.part === 'lower') === (part === 'lower')) return { index: i, pitch: at };
    found ??= { index: i, pitch: at };
  }
  return found;
}

/** The part of one hand, to study it alone. */
export function onlyHand<T extends Exercise>(exercise: T, hand: 'right' | 'left'): T {
  return { ...exercise, hands: [hand], events: exercise.events.filter(e => e.hand === hand) };
}
