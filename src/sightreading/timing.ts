import type { Exercise } from './generator';
import { handNames, turnsOf, type Judge } from './judge';
import { pitchName } from './music';
import { barFinder, barNumbers } from './page';

/** How the notes followed each other in time, whatever the tempo the student chose. */
export interface Timing {
  /** Beats per minute, in the figure of the piece. */
  bpm: number;
  /** How far the notes were from an even pulse, on average: in % of the time between them, and in ms. */
  variation: number;
  ms: number;
  /** Stops between two notes that were both right. */
  pauses: number;
  /** What stands out, in a sentence; empty when nothing does. */
  remark: string;
  /** Even enough to go faster. */
  even: boolean;
}

/** Fewer intervals than this say nothing about a pulse. */
const ENOUGH = 8;
/** An interval this many times longer than the ones around it is a stop, not an uneven note. */
const STOP = 1.8;
/** Neighbours on each side that give the pulse at a note, so that a gradual change of tempo is not unevenness. */
const AROUND = 4;
/** Up to these variations, in %. They are limits of the app, not of an examination. */
const levels = [
  [5, 'muito regular'],
  [10, 'regular'],
  [18, 'um pouco irregular'],
] as const;
export const evennessText = (variation: number) =>
  levels.find(([most]) => variation <= most)?.[1] ?? 'irregular';

type Pace = Pick<Timing, 'bpm' | 'variation' | 'pauses'>;
/** "mais rápido e mais regular": this time against the one before, both played in the same way. */
export function comparedTo(before: Pace, { bpm, variation, pauses }: Pace) {
  const faster = Math.abs(bpm - before.bpm) >= Math.max(2, 0.03 * before.bpm) ? bpm - before.bpm : 0;
  const evener =
    before.pauses - pauses ||
    (Math.abs(before.variation - variation) >= 2 ? before.variation - variation : 0);
  if (!faster && !evener) return 'quase igual';
  return [
    faster ? (faster > 0 ? 'mais rápido' : 'mais devagar') : 'no mesmo andamento',
    evener ? (evener > 0 ? 'mais regular' : 'menos regular') : 'com a mesma regularidade',
  ].join(' e ');
}

const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
export function median(list: number[]) {
  const sorted = [...list].sort((a, b) => a - b),
    half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/** Whether two groups differ by more than the unevenness of the notes would give by itself. */
function apart(a: number[], b: number[]) {
  const squares = (list: number[]) => list.reduce((sum, n) => sum + (n - mean(list)) ** 2, 0);
  const spread = Math.sqrt((squares(a) + squares(b)) / (a.length + b.length - 2));
  return Math.abs(mean(a) - mean(b)) >= 2.5 * spread * Math.sqrt(1 / a.length + 1 / b.length);
}

/** From one instant of the page to the next one, as it was played. */
export interface Step {
  /** Where it arrives, and the notes there. */
  tick: number;
  events: number[];
  /** Its length on the page, in sixteenths, and the seconds that each of them took. */
  span: number;
  pace: number;
}
/** The steps that say something about the pulse: without the ones where the student looked for a note. */
export function stepsOf(judge: Judge): Step[] {
  // Notes of the same instant are one moment, at the mean of their times: hands are never exactly together.
  const moments = new Map<number, { times: number[]; events: number[]; clean: boolean }>();
  for (const { id, tick, event } of judge.targets) {
    const time = judge.played.get(id);
    if (time === undefined) continue;
    const moment = moments.get(tick) ?? { times: [], events: [], clean: true };
    moment.times.push(time);
    moment.events.push(event);
    // Looking for a wrong note takes time, but the mistake is already counted.
    if (judge.statuses.get(id) === 'fixed') moment.clean = false;
    moments.set(tick, moment);
  }
  const line = [...moments]
    .sort(([a], [b]) => a - b)
    .map(([tick, m]) => ({ ...m, tick, time: mean(m.times) }));
  return line
    .slice(1)
    .map(({ tick, events, clean, time }, i) => ({
      tick,
      events,
      clean,
      span: tick - line[i].tick,
      pace: Math.max(0.001, time - line[i].time) / (tick - line[i].tick),
    }))
    .filter(step => step.clean && !judge.breaks?.has(step.tick));
}

/** Each step against the pulse around it. */
export const comparedOf = (steps: Step[]) =>
  steps.map((step, i) => {
    const near = steps.slice(Math.max(0, i - AROUND), i + AROUND + 1).map(s => s.pace);
    const pulse = median(near),
      ratio = step.pace / pulse;
    return {
      ...step,
      pulse,
      ratio,
      /** A stop, rather than an uneven note. */
      stop: ratio >= STOP,
      // A note is part of its own pulse, which makes it look closer to it than it was.
      off: near.length > 1 ? (Math.abs(ratio - 1) * near.length) / (near.length - 1) : 0,
    };
  });

/** Tempo and evenness of what was played, or null when there is too little to measure. `beat` in sixteenths. */
export function timingOf(exercise: Exercise, judge: Judge, beat: number): Timing | null {
  const steps = stepsOf(judge);
  if (steps.length < ENOUGH) return null;
  const compared = comparedOf(steps);
  const stops = compared.filter(s => s.stop),
    steady = compared.filter(s => !s.stop);
  if (steady.length < ENOUGH) return null;

  // Within what a reading can keep (see model.ts).
  const tempo = (list: typeof steady) =>
    Math.min(2000, Math.max(1, Math.round(60 / (median(list.map(s => s.pace)) * beat))));
  const off = (list: typeof steady) => 100 * mean(list.map(s => s.off));
  const variation = Math.round(off(steady));

  const barOf = barFinder(exercise);
  const standsOut = () => {
    if (stops.length) {
      const longest = stops.reduce((a, b) => (b.ratio > a.ratio ? b : a));
      const note = pitchName(exercise.events[longest.events[0]].pitches.at(-1)!);
      const where = `antes de ${note}, no compasso ${barOf(longest.tick)}`;
      return stops.length === 1
        ? `Você parou uma vez, ${where}.`
        : `Você parou ${stops.length} vezes. A pausa mais longa foi ${where}.`;
    }
    // Each hand passes the thumb at its own places: one that is late must not hide behind the other.
    const turns = turnsOf(exercise);
    const usual = steady.filter(s => !s.events.some(event => turns.has(event))).map(s => s.ratio);
    const late = exercise.hands
      .map(hand => {
        const turned = steady
          .filter(s => s.events.some(event => turns.has(event) && exercise.events[event].hand === hand))
          .map(s => s.ratio);
        const enough = turned.length >= 2 && usual.length >= 2 && apart(turned, usual);
        return { hand, more: enough ? Math.round(100 * (mean(turned) / mean(usual) - 1)) : 0 };
      })
      .sort((a, b) => b.more - a.more)[0];
    if (late.more >= 10)
      return `Nas passagens do polegar da mão ${handNames[late.hand]}, você demora ${late.more}% a mais do que nas outras notas.`;
    const third = Math.floor(steady.length / 3);
    if (third >= 4) {
      const [start, end] = [steady.slice(0, third), steady.slice(-third)];
      const [from, to] = [tempo(start), tempo(end)];
      if (
        Math.max(from, to) >= 1.12 * Math.min(from, to) &&
        apart(
          start.map(s => s.pace),
          end.map(s => s.pace),
        )
      )
        return `Você ${to > from ? 'acelerou' : 'desacelerou'}: começou perto de ${from} e terminou perto de ${to} BPM.`;
    }
    if (variation > levels[1][0]) {
      const uneven = [...new Set(barNumbers(exercise))]
        .map(bar => ({ bar, inside: steady.filter(s => barOf(s.tick) === bar) }))
        .filter(b => b.inside.length >= 4)
        .map(({ bar, inside }) => ({ bar, off: off(inside) }))
        .sort((a, b) => b.off - a.off);
      if (uneven.length > 1 && uneven[0].off >= 1.4 * variation)
        return `O compasso ${uneven[0].bar} foi o menos regular.`;
    }
    return '';
  };
  const remark = standsOut();
  return {
    bpm: tempo(steady),
    variation,
    ms: Math.round(1000 * mean(steady.map(s => s.off * s.pulse * s.span))),
    pauses: stops.length,
    remark,
    even: !stops.length && !remark && variation <= levels[1][0],
  };
}
