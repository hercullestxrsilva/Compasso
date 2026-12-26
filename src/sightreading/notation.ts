import {
  Accidental,
  Articulation,
  BarlineType,
  Beam,
  Dot,
  Formatter,
  Fraction,
  KeySignature,
  ModifierPosition,
  RenderContext,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Voice,
} from 'vexflow/bravura';
import { targetId, type Exercise, type ReadingEvent, type ReadingHand } from './generator';
import { meters } from './levels';
import { letterOf, letters, octaveOf } from './music';
import { measuresOf } from './page';

/** Where things ended up on the page, in CSS pixels from its top left corner. */
export interface ScoreLayout {
  width: number;
  height: number;
  scale: number;
  /** Outer staff lines of each system. */
  systems: { top: number; bottom: number }[];
  bars: { system: number; x: number; noteX: number; end: number }[];
  /** Note columns and bar ends, in time order; see positionAt. */
  anchors: { tick: number; x: number; system: number }[];
  /** Note heads by target id. */
  heads: Map<string, { x: number; y: number; hand: ReadingHand; system: number; element: Element | null }>;
  /** Vertical extent of each figure with its stem, by index in exercise.events. */
  figures: Map<number, { x: number; top: number; bottom: number; hand: ReadingHand; system: number }>;
}

/** Sixteenths → VexFlow duration and dots. */
const durations: Record<number, [string, number]> = {
  1: ['16', 0],
  2: ['8', 0],
  3: ['8', 1],
  4: ['q', 0],
  6: ['q', 1],
  8: ['h', 0],
  12: ['h', 1],
  16: ['w', 0],
  24: ['w', 1],
};
const HEADROOM = 44,
  STAFF = 40,
  /** Between the two staves: middle C sits in the middle of it. */
  GAP = 78,
  /** With the slurs and dynamics of a printed piece in it. */
  PRINTED_GAP = 96,
  FOOTROOM = 50;
type Clef = 'treble' | 'bass';
/** Usual places of the signs beside the treble clef; two octaves lower beside the bass one. */
const signPlaces: Record<string, string> = {
  'F#': 'f/5',
  'C#': 'c/5',
  'G#': 'g/5',
  'D#': 'd/5',
  'A#': 'a/4',
  'E#': 'e/5',
  'B#': 'b/4',
  Bb: 'b/4',
  Eb: 'e/5',
  Ab: 'a/4',
  Db: 'd/5',
  Gb: 'g/4',
  Cb: 'c/5',
  Fb: 'f/4',
};

/** The letters of p, mf, sf… as drawn in scores (SMuFL). */
const dynamicSigns: Record<string, string> = {
  p: '\uE520',
  m: '\uE521',
  f: '\uE522',
  s: '\uE524',
  z: '\uE525',
};

const signOf = (alter: number) => (alter > 0 ? '#' : alter < 0 ? 'b' : '');

function staveNote(event: ReadingEvent, clef: Clef, barTicks: number) {
  if (!event.pitches.length) {
    const wholeBar = event.ticks === barTicks;
    const [duration, dots] = wholeBar ? ['w', 0] : durations[event.ticks];
    return new StaveNote({
      keys: [wholeBar ? (clef === 'treble' ? 'd/5' : 'f/3') : clef === 'treble' ? 'b/4' : 'd/3'],
      duration: `${duration}r`,
      dots: Number(dots),
      clef,
      alignCenter: wholeBar,
    });
  }
  const [duration, dots] = durations[event.ticks];
  const note = new StaveNote({
    keys: event.pitches.map(
      ({ step, alter }) => `${letters[letterOf(step)].toLowerCase()}${signOf(alter)}/${octaveOf(step)}`,
    ),
    duration,
    dots,
    clef,
    autoStem: true,
  });
  if (dots) Dot.buildAndAttach([note], { all: true });
  return note;
}

/** The music fonts are part of the bundle; they only need a moment to be decoded. */
export const fontsReady = () =>
  Promise.all([document.fonts.load('30px Bravura'), document.fonts.load('12px Academico')]);

/**
 * Slurs and dynamics of a printed piece, between the staves: outside them there is room for fingers, note names
 * and the marks of the result.
 */
function drawMarks(
  context: RenderContext,
  exercise: Exercise,
  { figures, bars, systems, scale }: ScoreLayout,
) {
  const pair = exercise.hands.length === 2;
  const staffOf = (hand: ReadingHand, system: number) => {
    const { top, bottom } = systems[system];
    const upper = !pair || hand === 'right';
    const from = upper ? top / scale : bottom / scale - STAFF;
    return { top: from, bottom: from + STAFF };
  };
  for (const hand of exercise.hands) {
    // Below the right hand, above the left one.
    const side = hand === 'right' ? 1 : -1;
    const edge = (index: number) => {
      const figure = figures.get(index)!;
      return (side > 0 ? figure.bottom : figure.top) / scale;
    };
    let from: number | null = null;
    exercise.events.forEach((event, index) => {
      if (event.hand !== hand || !event.slur) return;
      if (event.slur !== 'start' && from !== null) {
        const start = from,
          [first, last] = [figures.get(start)!.system, figures.get(index)!.system];
        for (let system = first; system <= last; system++) {
          const inside = [...figures].filter(
            ([i, f]) => i >= start && i <= index && f.hand === hand && f.system === system,
          );
          if (!inside.length) continue;
          const line = bars.filter(b => b.system === system),
            staff = staffOf(hand, system),
            nearest = side > 0 ? staff.bottom : staff.top;
          const ends = [inside[0][0], inside[inside.length - 1][0]];
          const x1 = system === first ? figures.get(ends[0])!.x / scale : line[0].noteX / scale - 8,
            x2 = system === last ? figures.get(ends[1])!.x / scale : line[line.length - 1].end / scale - 3;
          const [y1, y2] = ends.map(i => (side > 0 ? Math.max : Math.min)(edge(i) + side * 7, nearest));
          // The arc clears every figure under it.
          const depth = Math.max(
            Math.min(9, 5 + (x2 - x1) / 60),
            ...inside.map(([i, f]) => {
              const along = (f.x / scale - x1) / Math.max(1, x2 - x1);
              return (edge(i) - (y1 + (y2 - y1) * along)) * side + 5;
            }),
          );
          const bend = Math.min(depth, 26) * (4 / 3) * side,
            third = (x2 - x1) / 4;
          context.beginPath();
          context.moveTo(x1, y1);
          context.bezierCurveTo(x1 + third, y1 + bend, x2 - third, y2 + bend, x2, y2);
          context.bezierCurveTo(x2 - third, y2 + bend + 2 * side, x1 + third, y1 + bend + 2 * side, x1, y1);
          context.closePath();
          context.fill();
        }
      }
      from = event.slur === 'end' ? null : index;
    });
  }
  context.save();
  exercise.events.forEach((event, index) => {
    const figure = event.dynamic && figures.get(index);
    if (!event.dynamic || !figure) return;
    const staff = staffOf(event.hand, figure.system);
    // Each hand on its side of the gap: both may have a sign on the same beat.
    const y =
      event.hand === 'right'
        ? Math.max(staff.bottom + 38, figure.bottom / scale + 22)
        : Math.min(staff.top - 18, figure.top / scale - 10);
    const signs = [...event.dynamic].map(c => dynamicSigns[c]);
    if (signs.every(Boolean)) context.setFont('Bravura', 28);
    else context.setFont('Georgia, serif', 13, 'normal', 'italic');
    context.fillText(signs.every(Boolean) ? signs.join('') : event.dynamic, figure.x / scale - 12, y);
  });
  context.restore();
}

/** Draws the exercise as SVG in `host`, breaking the lines to fit `width` CSS pixels. */
export function drawScore(host: HTMLDivElement, exercise: Exercise, width: number): ScoreLayout {
  host.replaceChildren();
  const { hands, printed } = exercise;
  const measures = measuresOf(exercise);
  const compound = !printed && meters[exercise.meter].beat === 6;
  const pair = hands.length === 2,
    gap = printed ? PRINTED_GAP : GAP;
  const left = pair ? 20 : 4;
  const clefOf = (hand: ReadingHand): Clef =>
    printed ? printed.clefs[hand] : hand === 'right' ? 'treble' : 'bass';
  /** The meter is written at the start and wherever it changes. */
  const meterAt = (bar: number) =>
    bar === 0 || measures[bar].meter !== measures[bar - 1].meter ? measures[bar].meter : null;

  const bars = measures.map(({ tick, ticks: barTicks, meter }, bar) => {
    const formatter = new Formatter();
    const [numerator, denominator] = meter.split('/').map(Number);
    const parts = hands.map(hand => {
      const events = exercise.events
        .map((event, index) => ({ event, index }))
        .filter(({ event }) => event.hand === hand && event.tick >= tick && event.tick < tick + barTicks);
      const notes = events.map(({ event }) => {
        const note = staveNote(event, clefOf(hand), barTicks);
        if (event.accent)
          note.addModifier(
            new Articulation('a>').setPosition(
              hand === 'right' ? ModifierPosition.ABOVE : ModifierPosition.BELOW,
            ),
          );
        return note;
      });
      const voice = new Voice({ numBeats: numerator, beatValue: denominator })
        .setMode(Voice.Mode.SOFT)
        .addTickables(notes);
      if (exercise.printed)
        // The signs of the book, courtesy ones included.
        events.forEach(({ event }, n) =>
          event.pitches.forEach(({ alter, sign }, p) => {
            if (sign) notes[n].addModifier(new Accidental(signOf(alter) || 'n'), p);
          }),
        );
      else Accidental.applyAccidentals([voice], exercise.key);
      const beams = Beam.generateBeams(notes, {
        groups: [new Fraction(compound ? 3 : 1, compound ? 8 : 4)],
      });
      formatter.joinVoices([voice]);
      return { hand, events, notes, voice, beams };
    });
    const need = formatter.preCalculateMinTotalWidth(parts.map(p => p.voice));
    // Signs that take room inside the line: a new meter and the dots of a repetition.
    const signs = (bar && meterAt(bar) ? 26 : 0) + (measures[bar].repeatFrom ? 18 : 0);
    return { formatter, parts, need: Math.max(62, need * 1.1 + 20) + signs };
  });

  const newStave = (
    hand: ReadingHand,
    x: number,
    y: number,
    w: number,
    first: boolean,
    time: string | null,
  ) => {
    const stave = new Stave(x, y, w),
      clef = clefOf(hand);
    if (first) {
      stave.addClef(clef);
      if (!exercise.printed) stave.addKeySignature(exercise.key);
      else if (exercise.printed.signature.length)
        new KeySignature('C')
          .setOrdered(
            exercise.printed.signature.map(({ step, alter }) => {
              const [letter, octave] = signPlaces[`${letters[letterOf(step)]}${signOf(alter)}`].split('/');
              return {
                type: signOf(alter),
                pitch: `${letter}/${clef === 'treble' ? octave : Number(octave) - 2}`,
              };
            }),
          )
          .addToStave(stave);
    }
    if (time) stave.addTimeSignature(time);
    return stave;
  };
  const header = (time: string | null) =>
    Math.max(...hands.map(hand => newStave(hand, 0, 0, 500, true, time).getNoteStartX()));
  const headers = [header(measures[0].meter), header(null)];
  // The same number of bars on every line, as in printed studies.
  const barsPerLine = (scale: number) =>
    (printed ? [6, 5, 4, 3, 2, 1] : [4, 2, 1]).find(size => {
      // 8 bars are 4 + 4, not 6 + 2.
      if (Math.ceil(bars.length / Math.ceil(bars.length / size)) < size) return false;
      for (let from = 0; from < bars.length; from += size) {
        const need = bars.slice(from, from + size).reduce((sum, b) => sum + b.need, 0);
        if (need + headers[from ? 1 : 0] > width / scale - 6 - left) return false;
      }
      return true;
    }) ?? 1;
  // Slightly smaller notes are better than one bar per line.
  const size = width < 520 ? 0.85 : width < 900 ? 1.05 : 1.25;
  const scale = [size, size * 0.88, size * 0.78].find(s => s > 0.78 && barsPerLine(s) > 1) ?? size;
  const perLine = barsPerLine(scale),
    right = width / scale - 6;

  const systemHeight = HEADROOM + STAFF + (pair ? gap + STAFF : 0) + FOOTROOM;
  const rows = Math.ceil(bars.length / perLine);
  const height = Math.ceil(rows * systemHeight * scale);
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const context = renderer.getContext();
  context.scale(scale, scale);

  const layout: ScoreLayout = {
    width,
    height,
    scale,
    systems: [],
    bars: [],
    anchors: [],
    heads: new Map(),
    figures: new Map(),
  };
  const drawn = new Map<number, { note: StaveNote; system: number }>();
  for (let system = 0; system < rows; system++) {
    const from = system * perLine,
      line = bars.slice(from, from + perLine);
    const top = system * systemHeight + HEADROOM;
    const lead = headers[system ? 1 : 0];
    // A shorter last line keeps the bar width of the others instead of stretching.
    const share = (right - left - lead) / line.reduce((sum, b) => sum + b.need, 0);
    layout.systems.push({
      top: top * scale,
      bottom: (top + STAFF + (pair ? gap + STAFF : 0)) * scale,
    });
    let x = left;
    line.forEach(({ formatter, parts, need }, i) => {
      const bar = from + i,
        last = bar === bars.length - 1,
        { tick, ticks: barTicks, repeatFrom, repeatTo } = measures[bar];
      const w = need * share + (i ? 0 : lead);
      const staves = parts.map((part, row) =>
        // Stave positions include VexFlow's own 40 units above the first line.
        newStave(part.hand, x, top - 40 + row * (STAFF + gap), w, i === 0, meterAt(bar)),
      );
      for (const stave of staves) {
        if (repeatFrom) stave.setBegBarType(BarlineType.REPEAT_BEGIN);
        if (repeatTo) stave.setEndBarType(BarlineType.REPEAT_END);
        else if (last) stave.setEndBarType(BarlineType.END);
      }
      const noteX = Math.max(...staves.map(stave => stave.getNoteStartX()));
      for (const stave of staves) {
        stave.setNoteStartX(noteX);
        stave.setContext(context).draw();
      }
      if (pair) {
        const connect = (type: 'brace' | 'singleLeft' | 'singleRight' | 'boldDoubleRight') =>
          new StaveConnector(staves[0], staves[1]).setType(type).setContext(context).draw();
        if (i === 0) {
          connect('brace');
          connect('singleLeft');
        }
        connect(last || repeatTo ? 'boldDoubleRight' : 'singleRight');
        if (repeatFrom)
          new StaveConnector(staves[0], staves[1])
            .setType('boldDoubleLeft')
            .setXShift(staves[0].getModifierXShift())
            .setContext(context)
            .draw();
      }
      formatter.format(
        parts.map(p => p.voice),
        staves[0].getNoteEndX() - noteX - Stave.defaultPadding,
      );
      parts.forEach((part, row) => {
        part.voice.draw(context, staves[row]);
        for (const beam of part.beams) beam.setContext(context).draw();
        part.events.forEach(({ event, index }, n) => {
          const note = part.notes[n];
          drawn.set(index, { note, system });
          const center = (note.getAbsoluteX() + note.getGlyphWidth() / 2) * scale;
          if (event.pitches.length || event.ticks !== barTicks)
            layout.anchors.push({ tick: event.tick, x: center, system });
          const heads = note.getSVGElement()?.querySelectorAll('.vf-notehead');
          event.pitches.forEach((_, p) =>
            layout.heads.set(targetId(index, p), {
              x: center,
              y: note.getYs()[p] * scale,
              hand: part.hand,
              system,
              element: heads?.[p] ?? null,
            }),
          );
          if (event.pitches.length) {
            const { topY, baseY } = note.getStemExtents();
            const ys = [topY, baseY, ...note.getYs()].filter(Number.isFinite);
            // An accent is outside the staff, and so is whatever is written next to it.
            const above = event.accent && part.hand === 'right' ? 15 : 0,
              below = event.accent && part.hand === 'left' ? 15 : 0;
            const staffTop = top + row * (STAFF + gap);
            layout.figures.set(index, {
              x: center,
              top: (above ? Math.min(...ys, staffTop) - above : Math.min(...ys)) * scale,
              bottom: (below ? Math.max(...ys, staffTop + STAFF) + below : Math.max(...ys)) * scale,
              hand: part.hand,
              system,
            });
          }
        });
      });
      layout.bars.push({ system, x: x * scale, noteX: noteX * scale, end: (x + w) * scale });
      layout.anchors.push({ tick: tick + barTicks, x: (x + w) * scale, system });
      x += w;
    });
  }
  exercise.events.forEach((event, index) => {
    if (!event.tied) return;
    const from = drawn.get(index - 1)!,
      to = drawn.get(index)!;
    const tie = (firstNote: StaveNote | null, lastNote: StaveNote | null) =>
      new StaveTie({ firstNote, lastNote, firstIndexes: [0], lastIndexes: [0] }).setContext(context).draw();
    if (from.system === to.system) tie(from.note, to.note);
    else {
      tie(from.note, null);
      tie(null, to.note);
    }
  });
  if (printed) drawMarks(context, exercise, layout);
  // Ends of bars come before the first note of the next one, which may be on another line.
  layout.anchors.sort((a, b) => a.tick - b.tick || a.system - b.system || b.x - a.x);
  host.querySelector('svg')?.setAttribute('aria-hidden', 'true');
  return layout;
}

/** The place of an instant on the page, between the columns around it. */
export function positionAt({ anchors }: ScoreLayout, tick: number) {
  let at = 0;
  while (at < anchors.length - 1 && anchors[at + 1].tick <= tick) at++;
  const here = anchors[at],
    next = anchors.slice(at + 1).find(a => a.tick > here.tick);
  if (!next || next.system !== here.system || tick <= here.tick) return here;
  const part = (tick - here.tick) / (next.tick - here.tick);
  return { ...here, x: here.x + (next.x - here.x) * Math.min(1, part) };
}
