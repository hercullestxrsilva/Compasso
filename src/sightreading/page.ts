import type { Clef, Exercise, Measure, ReadingHand } from './generator';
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
