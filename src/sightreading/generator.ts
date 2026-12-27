import {
  cells,
  compoundCells,
  levelSpec,
  meters,
  type Accompaniment,
  type Level,
  type Meter,
} from './levels';
import { isMinorKey, letterOf, midiOf, signatureAlter, tonicLetterIndex, type Pitch } from './music';

export type ReadingHand = 'right' | 'left';
export type Clef = 'treble' | 'bass';
/** Signs written over or under a note. */
export type Mark = 'accent' | 'marcato' | 'staccato' | 'staccatissimo' | 'tenuto' | 'fermata';
export interface ReadingOptions {
  level: number;
  /** 'auto' follows the level. */
  hands: 'auto' | 'right' | 'left' | 'both';
  key: string;
  meter: 'auto' | Meter;
  /** 0 follows the level. */
  bars: number;
}
/** One figure on a staff: a note, a chord (pitches from low to high) or a rest (no pitches). */
export interface ReadingEvent {
  hand: ReadingHand;
  /** Start and length in sixteenths from the first bar. */
  tick: number;
  ticks: number;
  pitches: Pitch[];
  /** Continues the previous figure (a tie): it is held, not played again. */
  tied?: boolean;
  /** Suggested finger, only on the first note of a five-finger position. */
  finger?: number;
  /** Marks of a printed piece; 'both' ends one slur and starts the next. */
  slur?: 'start' | 'end' | 'both';
  marks?: Mark[];
  dynamic?: string;
  /** Set in the bars where the staff has two parts, each with its own rhythm. */
  part?: 'upper' | 'lower';
  /** So many notes in the time of so many, as three in the time of two: `ticks` is what it lasts, not the figure. */
  tuplet?: { notes: number; time: number };
  /** A silence that the page does not print. */
  hidden?: boolean;
  /** Under an 8va line: `pitches` hold the sound, and the page shows them this many octaves lower. */
  octave?: number;
  /** Small notes played quickly before this one; they are shown and heard, but not asked for. */
  graces?: Pitch[];
  /** The note above, that a trill alternates with this one. */
  trill?: Pitch;
  /** The note below, that a mordent touches quickly at the start of this one. */
  mordent?: Pitch;
}
/** A bar of a printed piece. */
export interface Measure {
  tick: number;
  ticks: number;
  meter: string;
  /** Repeat signs around it. They are shown, not followed: the second time is no longer at first sight. */
  repeatFrom?: boolean;
  repeatTo?: boolean;
  /** Ticks of its bar already gone, for the second part of a bar that a repeat sign divides. */
  into?: number;
  /** Start of the bracket for the first or the second time; both are played, one after the other. */
  ending?: 1 | 2;
  /** A new key signature from this bar on; empty when the signs are cancelled. */
  signature?: Pitch[];
}
/** What a piece of a book has and a generated exercise does not. */
export interface Printed {
  number: string;
  title: string;
  /** Letters with a sign beside the clef; the octave has no meaning. */
  signature: Pitch[];
  clefs: Record<ReadingHand, Clef>;
  /** Clefs that change along the piece, in order. */
  clefChanges: { hand: ReadingHand; tick: number; clef: Clef }[];
  measures: Measure[];
  /** Number of its first bar in the whole piece, when these are only some of its bars. */
  firstBar?: number;
  /** Length of the pulse of the metronome mark, in sixteenths. */
  beat: number;
  tempo?: { text?: string; bpm?: number };
  /** Chord symbols over the staff, as they are typed: "Bbm7(b5)". */
  chords?: { tick: number; symbol: string }[];
}
interface Page {
  /** Meter of the first bar. */
  meter: string;
  bars: number;
  /** Staves shown, from top to bottom. */
  hands: ReadingHand[];
  /** Each hand's figures in order; they fill every bar, except a pickup and the bar that completes it. */
  events: ReadingEvent[];
}
export interface GeneratedExercise extends Page {
  level: number;
  key: string;
  meter: Meter;
  printed?: undefined;
}
export interface PrintedExercise extends Page {
  printed: Printed;
}
export type Exercise = GeneratedExercise | PrintedExercise;

type Rng = () => number;
/** mulberry32: the same seed always gives the same exercise. */
export function randomFrom(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

const pick = <T>(rng: Rng, items: readonly T[]) => items[Math.floor(rng() * items.length)];
function weighted<T>(rng: Rng, items: readonly (readonly [T, number])[]) {
  let at = rng() * items.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [item, weight] of items) if ((at -= weight) < 0) return item;
  return items[items.length - 1][0];
}

const C4 = 28;
/** The hands never meet: the right one stays from middle C up, the left one below it. */
const limits = { right: [C4, 42], left: [14, C4 - 1] } as const;

/** Figures of a bar may start only where they are usually written, so the beat stays visible. */
function fits(length: number, at: number, meter: Meter) {
  const { bar } = meters[meter];
  if (at + length > bar) return false;
  if (meter === '6/8') return length < 12 || at === 0;
  if (length <= 4) return true;
  if (length > 8) return at === 0;
  return meter !== '4/4' || at % 8 === 0;
}
function rhythmBar(rng: Rng, level: Level, meter: Meter, first: boolean) {
  const compound = meter === '6/8';
  const source: Record<string, readonly number[]> = compound ? compoundCells : cells;
  // A level without compound figures still reads 6/8 when the student asks for it.
  const weights = Object.entries(
    compound ? (level.compound ?? { beat: 3, bar: 1, trochee: 2, eighths: 2 }) : level.rhythm,
  );
  const figures: number[] = [];
  let at = 0;
  while (at < meters[meter].bar) {
    const options = weights
      .map(([name, weight]) => [source[name], weight ?? 0] as const)
      .filter(([cell]) => {
        const length = cell.reduce((sum, n) => sum + Math.abs(n), 0);
        const rest = cell[0] < 0;
        return fits(length, at, meter) && !(rest && ((first && at === 0) || (figures.at(-1) ?? 0) < 0));
      });
    const cell = weighted(rng, options);
    figures.push(...cell);
    at += cell.reduce((sum, n) => sum + Math.abs(n), 0);
  }
  return figures;
}
const endings: Record<Meter, number[][]> = {
  '2/4': [[8]],
  '3/4': [[12], [4, 8]],
  '4/4': [[16], [8, 8], [4, 4, 8]],
  '6/8': [[12], [6, 6]],
};

/** One chord per bar, as scale degrees (0 = tonic): it opens and closes at home, with a dominant before. */
function harmony(rng: Rng, bars: number, minor: boolean) {
  const middle: [number, number][] = minor
    ? [
        [0, 2],
        [3, 3],
        [4, 3],
        [5, 2],
      ]
    : [
        [0, 2],
        [3, 3],
        [4, 3],
        [5, 2],
        [1, 2],
      ];
  const plan: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    if (bar === 0 || bar === bars - 1) plan.push(0);
    else if (bar === bars - 2 || (bars >= 8 && bar % 4 === 3)) plan.push(4);
    else
      plan.push(
        weighted(
          rng,
          middle.filter(([degree]) => degree !== plan.at(-1)),
        ),
      );
  }
  return plan;
}

interface Slot {
  tick: number;
  ticks: number;
  /** Chord of the bar. */
  root: number;
  strong: boolean;
}

export function generateExercise(options: ReadingOptions, seed: number): GeneratedExercise {
  const rng = randomFrom(seed);
  const level = levelSpec(options.level);
  const key = options.key === 'auto' ? pick(rng, level.keys) : options.key;
  const meter = options.meter === 'auto' ? pick(rng, level.meters) : options.meter;
  const bars = options.bars || level.bars;
  const { bar: barTicks, beat } = meters[meter];
  const tonic = tonicLetterIndex(key);
  const degree = (step: number) => letterOf(step - tonic);
  const chordTone = (step: number, root: number) => [0, 2, 4].includes(letterOf(degree(step) - root));
  const chords = harmony(rng, bars, isMinorKey(key));

  const layout =
    options.hands === 'both'
      ? level.hands === 'alternate'
        ? 'alternate'
        : 'both'
      : options.hands !== 'auto' || level.hands === 'one'
        ? 'one'
        : level.hands;
  const single: ReadingHand =
    options.hands === 'right' || options.hands === 'left'
      ? options.hands
      : pick(rng, ['right', 'right', 'left']);

  const fivefinger = level.span === 5;
  /** The keys a hand may use: its five-finger position, or a wider stretch of the staff. */
  const windowOf = (hand: ReadingHand): [number, number] => {
    if (fivefinger) {
      const lowest = hand === 'right' ? C4 : 17;
      const low = lowest + letterOf(tonic - lowest);
      return [low, low + 4];
    }
    const [bottom, top] =
      hand === 'right' ? [C4, level.span > 9 ? 42 : 39] : [level.span > 9 ? 14 : 16, C4 - 1];
    const low = bottom + Math.floor(rng() * Math.max(1, top - bottom - level.span + 2));
    return [low, Math.min(top, low + level.span - 1)];
  };

  /** Mostly steps, leaps that turn back, chord tones on the beat, and home at the end. */
  const melody = (slots: Slot[], [low, high]: [number, number], last: boolean) => {
    const range = Array.from({ length: high - low + 1 }, (_, i) => low + i);
    const homes = range.filter(step => degree(step) === 0);
    const line: number[] = [];
    slots.forEach((slot, i) => {
      const prev = line.at(-1),
        move = line.length > 1 ? prev! - line.at(-2)! : 0;
      const left = slots.length - 1 - i;
      const reach = (step: number) =>
        !last || homes.some(home => Math.abs(home - step) <= left * level.maxLeap);
      let choices = range.filter(
        step =>
          reach(step) &&
          (prev === undefined ? chordTone(step, slot.root) : Math.abs(step - prev) <= level.maxLeap),
      );
      if (!choices.length) choices = range.filter(reach);
      line.push(
        weighted(
          rng,
          choices.map(step => {
            if (prev === undefined) return [step, degree(step) === 0 ? 3 : 1] as const;
            const interval = step - prev,
              size = Math.abs(interval);
            let weight = size === 0 ? 0.5 : size === 1 ? 5 : size === 2 ? 2.5 : size < 5 ? 0.9 : 0.4;
            if (size === 0 && move === 0 && line.length > 1) weight = 0.02;
            if (Math.abs(move) > 2) weight *= size === 1 && interval * move < 0 ? 4 : 0.4;
            else if (interval * move > 0) weight *= 1.4;
            if (slot.strong) weight *= chordTone(step, slot.root) ? 3 : 0.5;
            return [step, weight] as const;
          }),
        ),
      );
    });
    return line;
  };

  const events: ReadingEvent[] = [];
  /** Lays figures bar by bar for one hand and fills them with a melody (rests are negative). */
  const sing = (hand: ReadingHand, from: number, to: number, rhythms: number[][], win: [number, number]) => {
    const figures = rhythms.slice(from, to).flatMap((bar, i) => {
      let tick = (from + i) * barTicks;
      return bar.map(length => {
        const at = tick;
        tick += Math.abs(length);
        return {
          tick: at,
          ticks: Math.abs(length),
          rest: length < 0,
          root: chords[from + i],
          strong: (at % barTicks) % (meter === '4/4' ? 8 : barTicks) === 0,
        };
      });
    });
    const line = melody(
      figures.filter(f => !f.rest),
      win,
      to === bars,
    );
    let at = 0;
    for (const { tick, ticks, rest } of figures)
      events.push({ hand, tick, ticks, pitches: rest ? [] : [{ step: line[at++], alter: 0 }] });
  };
  const silence = (hand: ReadingHand, bar: number) =>
    events.push({ hand, tick: bar * barTicks, ticks: barTicks, pitches: [] });

  const rhythms = Array.from({ length: bars }, (_, bar) => rhythmBar(rng, level, meter, bar === 0));
  // An idea that comes back is easier to grasp at a glance, and sounds like music.
  for (let bar = 2; bar < bars - 1; bar++) if (rng() < 0.4) rhythms[bar] = rhythms[bar - 2];
  rhythms[bars - 1] = pick(rng, endings[meter]);

  if (layout === 'one') sing(single, 0, bars, rhythms, windowOf(single));
  else if (layout === 'alternate') {
    const phrase = bars >= 8 ? 2 : 1;
    const windows = { right: windowOf('right'), left: windowOf('left') };
    let hand: ReadingHand = pick(rng, ['right', 'right', 'left']);
    for (let bar = 0; bar < bars; bar += phrase) {
      const to = Math.min(bars, bar + phrase);
      sing(hand, bar, to, rhythms, windows[hand]);
      const other: ReadingHand = hand === 'right' ? 'left' : 'right';
      for (let b = bar; b < to; b++) silence(other, b);
      hand = other;
    }
  } else {
    sing('right', 0, bars, rhythms, windowOf('right'));
    accompany(pick(rng, level.accompaniment));
  }

  function accompany(style: Accompaniment) {
    const win = windowOf('left');
    if (style === 'steps') {
      const calm: Level = { ...level, rhythm: { quarter: 3, half: 4 }, compound: { beat: 3, bar: 2 } };
      const own = Array.from({ length: bars }, (_, bar) => rhythmBar(rng, calm, meter, bar === 0));
      own[bars - 1] = [barTicks];
      sing('left', 0, bars, own, win);
      return;
    }
    let center = fivefinger ? win[0] + 2 : 21;
    for (let bar = 0; bar < bars; bar++) {
      const root = chords[bar],
        at = bar * barTicks,
        final = bar === bars - 1;
      const push = (tick: number, ticks: number, steps: number[]) =>
        events.push({
          hand: 'left',
          tick: at + tick,
          ticks,
          pitches: [...steps].sort((a, b) => a - b).map(step => ({ step, alter: 0 })),
        });
      const near = (steps: number[]) =>
        steps.reduce((best, step) => (Math.abs(step - center) < Math.abs(best - center) ? step : best));
      if (style === 'long') {
        const tones = Array.from({ length: win[1] - win[0] + 1 }, (_, i) => win[0] + i).filter(step =>
          final ? degree(step) === 0 : chordTone(step, root),
        );
        if (barTicks === 16 && !final && rng() < 0.5) {
          const first = pick(rng, tones);
          push(0, 8, [first]);
          push(8, 8, [near(tones.filter(step => step !== first).concat(tones.length > 1 ? [] : first))]);
        } else push(0, barTicks, [final ? near(tones) : pick(rng, tones)]);
        continue;
      }
      // The chord in the position closest to the previous one, below middle C.
      const [bottom, top] = limits.left;
      const voicings: number[][] = [];
      for (let low = bottom + 2; low + 4 <= top; low++) {
        if (!chordTone(low, root)) continue;
        const notes = [low];
        for (let step = low + 1; notes.length < 3; step++) if (chordTone(step, root)) notes.push(step);
        if (notes[2] <= top) voicings.push(notes);
      }
      const chord = voicings.reduce((best, notes) =>
        Math.abs(notes[1] - center) < Math.abs(best[1] - center) ? notes : best,
      );
      center = chord[1];
      const home = 17 + letterOf(tonic + root - 17);
      if (final)
        push(0, barTicks, style === 'broken' ? [home] : style === 'triads' ? chord : [home, home + 4]);
      else if (style === 'broken') {
        const [low, mid, high] = chord;
        const wave = barTicks === 12 ? [low, mid, high, mid, high, mid] : [low, high, mid, high];
        for (let i = 0; i < barTicks / 2; i++) push(i * 2, 2, [wave[i % wave.length]]);
      } else {
        const notes = style === 'triads' ? chord : rng() < 0.6 ? [chord[0], chord[2]] : [chord[0], chord[1]];
        if (barTicks === 16 && rng() < 0.6) {
          push(0, 8, notes);
          push(8, 8, notes);
        } else if (meter === '3/4' && rng() < 0.4) {
          push(0, 4, [chord[0]]);
          push(4, 8, chord.slice(1));
        } else if (meter === '6/8' && rng() < 0.5) {
          push(0, 6, notes);
          push(6, 6, notes);
        } else push(0, barTicks, notes);
      }
    }
  }

  const barOf = (event: ReadingEvent) => Math.floor(event.tick / barTicks);
  const lines = (['right', 'left'] as const).map(hand => events.filter(e => e.hand === hand));

  // A second note under the melody, always from the chord and still above middle C.
  if (level.doubles && layout === 'both')
    for (const event of lines[0]) {
      const top = event.pitches[0]?.step;
      if (top === undefined || event.ticks < 4 || event.tick % beat || rng() >= level.doubles) continue;
      const under = [2, 3, 5]
        .map(size => top - size)
        .filter(step => step >= C4 && chordTone(step, chords[barOf(event)]));
      if (under.length) event.pitches.unshift({ step: pick(rng, under), alter: 0 });
    }

  // A tie across the bar line, where the melody stays within reach. The last bar always starts afresh.
  if (level.ties)
    for (const line of lines)
      for (let i = 1; i < line.length - 1; i++) {
        const [before, event, after] = [line[i - 1], line[i], line[i + 1]];
        if (event.tick % barTicks || barOf(event) === bars - 1 || rng() >= 0.2) continue;
        if (before.pitches.length !== 1 || event.pitches.length !== 1 || before.tied) continue;
        const next = after.pitches.at(-1)?.step;
        if (next !== undefined && Math.abs(next - before.pitches[0].step) > level.maxLeap) continue;
        event.pitches = [{ ...before.pitches[0] }];
        event.tied = true;
      }

  for (const line of lines)
    line.forEach((event, i) => {
      const next = line[i + 1]?.pitches.at(-1)?.step;
      const dominant = chords[barOf(event)] === 4;
      for (const pitch of event.pitches) {
        pitch.alter = signatureAlter(key, pitch.step);
        if (!isMinorKey(key) || fivefinger) continue;
        // Harmonic minor: the seventh is raised over the dominant and on its way up to the tonic.
        const toTonic = event.pitches.length === 1 && next === pitch.step + 1;
        if (degree(pitch.step) === 6 && (dominant || toTonic)) pitch.alter++;
      }
    });
  // A chromatic step up into the next note (Fá♯ → Sol), unless the other hand holds the same letter.
  if (level.chromatic)
    lines[layout === 'one' ? (single === 'right' ? 0 : 1) : 0].forEach((event, i, line) => {
      const pitch = event.pitches[0],
        next = line[i + 1];
      if (event.pitches.length !== 1 || next?.pitches.length !== 1 || event.tied || next.tied) return;
      if (event.ticks > 4 || event.tick % barTicks === 0 || rng() >= level.chromatic) return;
      if (next.pitches[0].step !== pitch.step + 1 || pitch.alter > 0) return;
      if (midiOf(next.pitches[0]) - midiOf(pitch) !== 2) return;
      const clash = events.some(
        e =>
          e.hand !== event.hand &&
          e.tick < event.tick + event.ticks &&
          e.tick + e.ticks > event.tick &&
          e.pitches.some(p => letterOf(p.step) === letterOf(pitch.step)),
      );
      if (!clash) pitch.alter++;
    });
  for (const line of lines)
    line.forEach((event, i) => {
      if (event.tied) event.pitches = line[i - 1].pitches.map(p => ({ ...p }));
    });

  if (fivefinger)
    lines.forEach((line, i) => {
      const first = line.find(e => e.pitches.length);
      if (!first) return;
      const at = degree(first.pitches[0].step);
      first.finger = i === 0 ? at + 1 : 5 - at;
    });

  return {
    level: level.level,
    key,
    meter,
    bars,
    hands: layout === 'one' ? [single] : ['right', 'left'],
    events: lines.flatMap(line => line.sort((a, b) => a.tick - b.tick)),
  };
}

/** A note the student has to play. */
export interface Target {
  /** Index in exercise.events and in its pitches. */
  event: number;
  pitch: number;
  id: string;
  hand: ReadingHand;
  tick: number;
  midi: number;
}
export const targetId = (event: number, pitch: number) => `${event}.${pitch}`;
/** Every note to be played, in order; tied notes are only held. */
export function targetsOf(exercise: Exercise): Target[] {
  return exercise.events
    .flatMap((e, event) =>
      e.pitches.flatMap((p, pitch) =>
        e.tied || p.held
          ? []
          : [
              {
                event,
                pitch,
                id: targetId(event, pitch),
                hand: e.hand,
                tick: e.tick,
                midi: midiOf(p),
              },
            ],
      ),
    )
    .sort((a, b) => a.tick - b.tick || a.midi - b.midi);
}
