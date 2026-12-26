import type { Exercise, Measure } from './generator';
import { meters } from './levels';
import { letterOf, signatureAlter } from './music';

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

/** How the metronome counts the page. Ticks are sixteenths. */
export function pulseOf(exercise: Exercise) {
  const measures = measuresOf(exercise),
    last = measures[measures.length - 1],
    ticks = last.tick + last.ticks,
    bar = measures[0].ticks;
  const beat = exercise.printed ? exercise.printed.beat : meters[exercise.meter].beat;
  return {
    /** Length of a beat, and beats in the first bar and in the whole page. */
    beat,
    perBar: bar / beat,
    beats: ticks / beat,
    ticks,
    /** False when the meter changes: the first beat of a bar can no longer be counted from the start. */
    regular: ticks % bar === 0 && measures.every(m => m.tick % bar === 0),
  };
}

/** What the signs beside the clef do to a letter: 1 (sharp), -1 (flat) or 0. */
export const clefAlter = (exercise: Exercise, step: number) =>
  exercise.printed
    ? (exercise.printed.signature.find(s => letterOf(s.step) === letterOf(step))?.alter ?? 0)
    : signatureAlter(exercise.key, step);

/** The part of one hand, to study it alone. */
export function onlyHand<T extends Exercise>(exercise: T, hand: 'right' | 'left'): T {
  return { ...exercise, hands: [hand], events: exercise.events.filter(e => e.hand === hand) };
}
