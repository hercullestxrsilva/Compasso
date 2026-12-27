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

/**
 * The number of each bar, as a person counts them: a pickup belongs to the first one, and so do the two parts of
 * a bar that a repeat sign divides.
 */
export function barNumbers(exercise: Exercise): number[] {
  const measures = measuresOf(exercise),
    first = exercise.printed?.firstBar ?? 1;
  const start = exercise.events.reduce((least, e) => Math.min(least, e.tick), Infinity);
  let bar = first - 1;
  return measures.map(({ into }, i) => {
    // A pickup is a whole bar on the page, with nothing at its start.
    if (!into && !(i === 1 && start > 0 && first === 1)) bar++;
    return bar;
  });
}
/** Tells the number of the bar that is sounding at an instant. */
export function barFinder(exercise: Exercise) {
  const measures = measuresOf(exercise),
    numbers = barNumbers(exercise);
  return (tick: number) => numbers[Math.max(1, measures.filter(m => m.tick <= tick).length) - 1];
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

/** Some bars of a piece as an exercise of their own, or null when it does not have them. */
export function excerptOf(exercise: PrintedExercise, from: number, to: number): PrintedExercise | null {
  const { printed } = exercise,
    numbers = barNumbers(exercise);
  const measures = printed.measures.filter((_, i) => numbers[i] >= from && numbers[i] <= to);
  if (from > to || !measures.length || !numbers.includes(from) || !numbers.includes(to)) return null;
  const start = measures[0].tick,
    last = measures[measures.length - 1],
    end = last.tick + last.ticks;
  const events = exercise.events
    .filter(e => e.tick >= start && e.tick < end)
    .map(event => {
      const moved = { ...event, tick: event.tick - start };
      // What the bar before was holding is played here.
      if (event.tick === start) {
        delete moved.tied;
        moved.pitches = event.pitches.map(({ held: _held, ...pitch }) => pitch);
      }
      return moved;
    });
  const sounding = printed.chords?.filter(c => c.tick <= start).at(-1);
  return {
    ...exercise,
    meter: measures[0].meter,
    bars: to - from + 1,
    events,
    printed: {
      ...printed,
      firstBar: from,
      signature: signatureAt(exercise, start),
      clefs: { right: clefAt(exercise, 'right', start), left: clefAt(exercise, 'left', start) },
      clefChanges: printed.clefChanges
        .filter(c => c.tick > start && c.tick < end)
        .map(c => ({ ...c, tick: c.tick - start })),
      ...(printed.chords && {
        chords: [
          // The chord that the bar before was still holding.
          ...(sounding ? [{ ...sounding, tick: 0 }] : []),
          ...printed.chords
            .filter(c => c.tick > start && c.tick < end)
            .map(c => ({ ...c, tick: c.tick - start })),
        ],
      }),
      // Signs of a repeat that goes beyond these bars would say nothing here.
      measures: measures.map(({ tick, ticks, meter, into, signature }, i) => ({
        tick: tick - start,
        ticks,
        meter,
        ...(into && { into }),
        ...(i && signature && { signature }),
      })),
    },
  };
}

/** The part of one hand, to study it alone. */
export function onlyHand<T extends Exercise>(exercise: T, hand: 'right' | 'left'): T {
  return { ...exercise, hands: [hand], events: exercise.events.filter(e => e.hand === hand) };
}
