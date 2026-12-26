import {
  Accidental,
  BarlineType,
  Beam,
  Dot,
  Formatter,
  Fraction,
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
};
const HEADROOM = 44,
  STAFF = 40,
  /** Between the two staves: middle C sits in the middle of it. */
  GAP = 78,
  FOOTROOM = 50;

function staveNote(event: ReadingEvent, hand: ReadingHand, barTicks: number) {
  const clef = hand === 'right' ? 'treble' : 'bass';
  if (!event.pitches.length) {
    const wholeBar = event.ticks === barTicks;
    const [duration, dots] = wholeBar ? ['w', 0] : durations[event.ticks];
    return new StaveNote({
      keys: [wholeBar ? (hand === 'right' ? 'd/5' : 'f/3') : hand === 'right' ? 'b/4' : 'd/3'],
      duration: `${duration}r`,
      dots: Number(dots),
      clef,
      alignCenter: wholeBar,
    });
  }
  const [duration, dots] = durations[event.ticks];
  const note = new StaveNote({
    keys: event.pitches.map(
      ({ step, alter }) =>
        `${letters[letterOf(step)].toLowerCase()}${alter > 0 ? '#' : alter < 0 ? 'b' : ''}/${octaveOf(step)}`,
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

/** Draws the exercise as SVG in `host`, breaking the lines to fit `width` CSS pixels. */
export function drawScore(host: HTMLDivElement, exercise: Exercise, width: number): ScoreLayout {
  host.replaceChildren();
  const { hands, key, meter } = exercise;
  const { bar: barTicks, beat, numerator, denominator } = meters[meter];
  const pair = hands.length === 2;
  const left = pair ? 20 : 4;
  const clefOf = (hand: ReadingHand) => (hand === 'right' ? 'treble' : 'bass');

  const bars = Array.from({ length: exercise.bars }, (_, bar) => {
    const formatter = new Formatter();
    const parts = hands.map(hand => {
      const events = exercise.events
        .map((event, index) => ({ event, index }))
        .filter(({ event }) => event.hand === hand && Math.floor(event.tick / barTicks) === bar);
      const notes = events.map(({ event }) => staveNote(event, hand, barTicks));
      const voice = new Voice({ numBeats: numerator, beatValue: denominator })
        .setMode(Voice.Mode.SOFT)
        .addTickables(notes);
      Accidental.applyAccidentals([voice], key);
      const beams = Beam.generateBeams(notes, {
        groups: [new Fraction(beat === 6 ? 3 : 1, beat === 6 ? 8 : 4)],
      });
      formatter.joinVoices([voice]);
      return { hand, events, notes, voice, beams };
    });
    const need = formatter.preCalculateMinTotalWidth(parts.map(p => p.voice));
    return { formatter, parts, need: Math.max(62, need * 1.1 + 20) };
  });

  const newStave = (hand: ReadingHand, x: number, y: number, w: number, first: boolean, time: boolean) => {
    const stave = new Stave(x, y, w);
    if (first) stave.addClef(clefOf(hand)).addKeySignature(key);
    if (time) stave.addTimeSignature(meter);
    return stave;
  };
  const header = (time: boolean) =>
    Math.max(...hands.map(hand => newStave(hand, 0, 0, 500, true, time).getNoteStartX()));
  const headers = [header(true), header(false)];
  // The same number of bars on every line, as in printed studies: 4, 2 or 1.
  const barsPerLine = (scale: number) =>
    [4, 2, 1].find(size => {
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

  const systemHeight = HEADROOM + STAFF + (pair ? GAP + STAFF : 0) + FOOTROOM;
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
      bottom: (top + STAFF + (pair ? GAP + STAFF : 0)) * scale,
    });
    let x = left;
    line.forEach(({ formatter, parts, need }, i) => {
      const bar = from + i,
        last = bar === bars.length - 1;
      const w = need * share + (i ? 0 : lead);
      const staves = parts.map((part, row) =>
        // Stave positions include VexFlow's own 40 units above the first line.
        newStave(part.hand, x, top - 40 + row * (STAFF + GAP), w, i === 0, bar === 0),
      );
      const noteX = Math.max(...staves.map(stave => stave.getNoteStartX()));
      for (const stave of staves) {
        stave.setNoteStartX(noteX);
        if (last) stave.setEndBarType(BarlineType.END);
        stave.setContext(context).draw();
      }
      if (pair) {
        const connect = (type: 'brace' | 'singleLeft' | 'singleRight' | 'boldDoubleRight') =>
          new StaveConnector(staves[0], staves[1]).setType(type).setContext(context).draw();
        if (i === 0) {
          connect('brace');
          connect('singleLeft');
        }
        connect(last ? 'boldDoubleRight' : 'singleRight');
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
            layout.figures.set(index, {
              x: center,
              top: Math.min(...ys) * scale,
              bottom: Math.max(...ys) * scale,
              hand: part.hand,
              system,
            });
          }
        });
      });
      layout.bars.push({ system, x: x * scale, noteX: noteX * scale, end: (x + w) * scale });
      layout.anchors.push({ tick: (bar + 1) * barTicks, x: (x + w) * scale, system });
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
