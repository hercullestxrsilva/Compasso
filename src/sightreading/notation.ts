import {
  Accidental,
  Articulation,
  BarlineType,
  Beam,
  ClefNote,
  Dot,
  Formatter,
  Fraction,
  GhostNote,
  KeySignature,
  ModifierPosition,
  Note,
  NoteSubGroup,
  RenderContext,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Stem,
  Tuplet,
  Voice,
} from 'vexflow/bravura';
import {
  targetId,
  type Clef,
  type Exercise,
  type Mark,
  type ReadingEvent,
  type ReadingHand,
} from './generator';
import { meters } from './levels';
import { letterOf, letters, octaveOf, type Pitch } from './music';
import { clefAt, measuresOf, signatureAt, tieSource } from './page';

/** Where things ended up on the page, in CSS pixels from its top left corner. */
export interface ScoreLayout {
  width: number;
  height: number;
  scale: number;
  /** Outer staff lines of each system, and the band of the page that belongs to it. */
  systems: { top: number; bottom: number; from: number; to: number }[];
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
  FOOTROOM = 50,
  /** A line of text (finger or note name) and the air around it, in CSS pixels. */
  LABEL = 18;
/** Room above, between and below the staves of a line, in staff units. */
interface Room {
  head: number;
  gap: number;
  foot: number;
}
/** Something drawn outside a staff: how far it reaches from the outer line, over a stretch of the page. */
interface Reach {
  hand: ReadingHand;
  above: boolean;
  system: number;
  x1: number;
  x2: number;
  by: number;
}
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

/** VexFlow's names of the marks. */
const markCodes: Record<Mark, string> = {
  staccato: 'a.',
  tenuto: 'a-',
  accent: 'a>',
  marcato: 'a^',
  fermata: 'a@a',
};
/** The side of the staff that belongs to an event: with two parts, each has its own. */
const goesAbove = (event: ReadingEvent) => (event.part ? event.part === 'upper' : event.hand === 'right');
/** Room taken by the marks that go outside the staff, one over the other. */
function outerRoom(event: ReadingEvent) {
  const room = { above: 0, below: 0 };
  for (const mark of event.marks ?? [])
    if (mark === 'fermata') room[event.part === 'lower' ? 'below' : 'above'] += 24;
    else if (mark === 'accent' || mark === 'marcato') room[goesAbove(event) ? 'above' : 'below'] += 15;
  return room;
}

const signOf = (alter: number) => (alter > 0 ? '#' : alter < 0 ? 'b' : '');

/** The figure in VexFlow. `others` are the notes of the other part of the staff, that a rest has to clear. */
function staveNote(event: ReadingEvent, clef: Clef, barTicks: number, others: number[]) {
  const wholeBar = !event.pitches.length && !event.hidden && event.ticks === barTicks;
  const [duration, dots] = wholeBar
    ? (['w', 0] as const)
    : durations[Math.round(event.triplet ? event.ticks * 1.5 : event.ticks)];
  if (event.hidden) return new GhostNote({ duration, dots });
  if (!event.pitches.length) {
    // The rests of two parts make room for each other.
    const shift = event.part === 'upper' ? 2 : event.part === 'lower' ? -4 : 0;
    let step = (clef === 'treble' ? 34 : 22) + (wholeBar ? 2 : 0) + shift;
    // VexFlow moves the short rests; the centred one goes over or under the whole bar, always on a line.
    if (wholeBar && others.length)
      if (event.part === 'upper') while (step < Math.max(...others) + 3) step += 2;
      else while (step > Math.min(...others) - 3) step -= 2;
    return new StaveNote({
      keys: [`${letters[letterOf(step)].toLowerCase()}/${octaveOf(step)}`],
      duration: `${duration}r`,
      dots,
      clef,
      alignCenter: wholeBar,
    });
  }
  const note = new StaveNote({
    keys: event.pitches.map(
      ({ step, alter }) => `${letters[letterOf(step)].toLowerCase()}${signOf(alter)}/${octaveOf(step)}`,
    ),
    duration,
    dots,
    clef,
    ...(event.part ? { stemDirection: event.part === 'upper' ? Stem.UP : Stem.DOWN } : { autoStem: true }),
  });
  if (dots) Dot.buildAndAttach([note], { all: true });
  return note;
}

/** When both parts play the same note side by side, the dot of the left one goes after the right one. */
function clearDots(parts: { row: number; events: { event: ReadingEvent }[]; notes: Note[] }[]) {
  for (const part of parts)
    part.events.forEach(({ event }, n) => {
      const note = part.notes[n];
      if (!(note instanceof StaveNote)) return;
      const dots = note.getModifiersByType('Dot');
      if (!dots.length) return;
      for (const other of parts) {
        if (other === part || other.row !== part.row) continue;
        const at = other.events.findIndex(
          o =>
            o.event.tick === event.tick &&
            o.event.pitches.some(p => event.pitches.some(q => q.step === p.step)),
        );
        const beside = other.notes[at];
        if (!(beside instanceof StaveNote) || beside.getXShift() <= note.getXShift()) continue;
        for (const dot of dots) dot.setXShift(dot.getXShift() + beside.getXShift() - note.getXShift());
      }
    });
}

/** Marks go over or under the note, as in the book: the small ones beside the head, the others outside. */
function addMarks(event: ReadingEvent, note: StaveNote) {
  for (const mark of event.marks ?? []) {
    const small = mark === 'staccato' || mark === 'tenuto';
    const above =
      mark === 'fermata'
        ? event.part !== 'lower'
        : small && !event.part && event.pitches.length
          ? note.getStemDirection() === Stem.DOWN
          : goesAbove(event);
    note.addModifier(
      new Articulation(mark === 'fermata' && !above ? 'a@u' : markCodes[mark]).setPosition(
        above ? ModifierPosition.ABOVE : ModifierPosition.BELOW,
      ),
    );
  }
}

/** Ranges of the figures that share the number of a triplet. */
function tripletsOf(events: ReadingEvent[]) {
  const groups: [number, number][] = [];
  let from = -1,
    ticks = 0;
  events.forEach((event, i) => {
    if (!event.triplet) return;
    if (from < 0) [from, ticks] = [i, 0];
    ticks += event.ticks;
    if (Math.abs(ticks - Math.round(ticks)) > 0.01) return;
    groups.push([from, i + 1]);
    from = -1;
  });
  return groups;
}

/** How eighths are joined in a bar of a book: by half bars when nothing is shorter or longer in them. */
function beamGroups(events: ReadingEvent[], tick: number, meter: string) {
  const [numerator, denominator] = meter.split('/').map(Number);
  if (denominator === 8 && numerator % 3 === 0) return [new Fraction(3, 8)];
  const bar = (numerator * 16) / denominator,
    size = meter === '3/4' ? 12 : 8;
  const groups: Fraction[] = [];
  for (let from = 0; from < bar; from += size) {
    const inside = events.filter(e => e.tick - tick >= from && e.tick - tick < from + size);
    const plain = from + size <= bar && inside.every(e => e.ticks === 2 && e.pitches.length);
    if (plain) groups.push(new Fraction(size / 4, 4));
    else for (let at = from; at < Math.min(bar, from + size); at += 4) groups.push(new Fraction(1, 4));
  }
  return groups;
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
  columns: ReadonlyMap<number, { x: number; system: number }>,
  reaches: Reach[],
) {
  const pair = exercise.hands.length === 2;
  const staffOf = (hand: ReadingHand, system: number) => {
    const { top, bottom } = systems[system];
    const upper = !pair || hand === 'right';
    const from = upper ? top / scale : bottom / scale - STAFF;
    return { top: from, bottom: from + STAFF };
  };
  for (const hand of exercise.hands)
    for (const lower of [false, true]) {
      const mine = (index: number) => {
        const event = exercise.events[index];
        return event.hand === hand && (event.part === 'lower') === lower;
      };
      let from: number | null = null;
      exercise.events.forEach((event, index) => {
        if (!mine(index) || !event.slur) return;
        if (event.slur !== 'start' && from !== null) drawSlur(from, index, mine);
        from = event.slur === 'end' ? null : index;
      });
    }
  function drawSlur(start: number, index: number, mine: (index: number) => boolean) {
    const { hand } = exercise.events[start];
    // Below the right hand and above the left one; with two parts, over the upper and under the lower.
    const part = exercise.events.slice(start, index + 1).find((e, i) => mine(start + i) && e.part)?.part;
    const side = part ? (part === 'upper' ? -1 : 1) : hand === 'right' ? 1 : -1;
    const edge = (index: number) => {
      const figure = figures.get(index)!;
      return (side > 0 ? figure.bottom : figure.top) / scale;
    };
    const [first, last] = [figures.get(start)!.system, figures.get(index)!.system];
    for (let system = first; system <= last; system++) {
      const inside = [...figures].filter(
        ([i, f]) => i >= start && i <= index && mine(i) && f.system === system,
      );
      if (!inside.length) continue;
      const line = bars.filter(b => b.system === system),
        staff = staffOf(hand, system),
        nearest = side > 0 ? staff.bottom : staff.top;
      const ends = [inside[0][0], inside[inside.length - 1][0]];
      const x1 = system === first ? figures.get(ends[0])!.x / scale : line[0].noteX / scale - 8,
        x2 = system === last ? figures.get(ends[1])!.x / scale : line[line.length - 1].end / scale - 3;
      const [y1, y2] = ends.map(i => (side > 0 ? Math.max : Math.min)(edge(i) + side * 3, nearest));
      // Long arcs rise near their ends, like the engraved ones, and then run almost flat.
      const reach = Math.min((x2 - x1) / 4, 60);
      const at = (t: number, a: number, b: number, c: number, d: number) =>
        a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
      // The arc clears every figure under it.
      const heights = inside
        .filter(([i]) => !ends.includes(i))
        .map(([i, f]) => {
          let [low, high] = [0, 1];
          for (let step = 0; step < 12; step++) {
            const t = (low + high) / 2;
            if (at(t, x1, x1 + reach, x2 - reach, x2) < f.x / scale) low = t;
            else high = t;
          }
          const clear = (edge(i) - at(low, y1, y1, y2, y2)) * side + 4;
          return clear / (3 * low * (1 - low));
        });
      const bend = Math.min(36, Math.max(Math.min(12, 7 + (x2 - x1) / 45), ...heights)) * side;
      context.beginPath();
      context.moveTo(x1, y1);
      context.bezierCurveTo(x1 + reach, y1 + bend, x2 - reach, y2 + bend, x2, y2);
      context.bezierCurveTo(x2 - reach, y2 + bend + 2 * side, x1 + reach, y1 + bend + 2 * side, x1, y1);
      context.closePath();
      context.fill();
      const peak = Math[side > 0 ? 'max' : 'min'](y1, y2) + bend * 0.75;
      reaches.push({
        hand,
        above: side < 0,
        system,
        x1,
        x2,
        by: side > 0 ? peak - staff.bottom : staff.top - peak,
      });
    }
  }
  context.save();
  exercise.events.forEach((event, index) => {
    const column = columns.get(index);
    if (!event.dynamic || !column) return;
    const staff = staffOf(event.hand, column.system),
      x1 = column.x / scale - 12,
      x2 = x1 + 12 + event.dynamic.length * 7;
    // What the sign has to clear: the figures of both parts and the finger written under the lower one.
    const near = [...figures].filter(
      ([, f]) =>
        f.hand === event.hand && f.system === column.system && f.x / scale > x1 - 8 && f.x / scale < x2 + 8,
    );
    const lowest = Math.max(
      ...near.map(([i, f]) => {
        const { part, finger } = exercise.events[i];
        return (f.bottom + (part === 'lower' && finger ? LABEL : 0)) / scale;
      }),
    );
    const highest = Math.min(
      ...near.map(([i, f]) => {
        const { part, finger } = exercise.events[i];
        return (f.top - (part === 'upper' && finger ? LABEL : 0)) / scale;
      }),
    );
    // Each hand on its side of the gap: both may have a sign on the same beat.
    const right = event.hand === 'right',
      y = right ? Math.max(staff.bottom + 38, lowest + 22) : Math.min(staff.top - 18, highest - 10);
    reaches.push({
      hand: event.hand,
      above: !right,
      system: column.system,
      x1,
      x2,
      by: right ? y + 6 - staff.bottom : staff.top - y + 16,
    });
    const signs = [...event.dynamic].map(c => dynamicSigns[c]);
    if (signs.every(Boolean)) context.setFont('Bravura', 28);
    else context.setFont('Georgia, serif', 13, 'normal', 'italic');
    context.fillText(signs.every(Boolean) ? signs.join('') : event.dynamic, x1, y);
  });
  context.restore();
}

/** The room that each line needs so that nothing drawn outside a staff meets something else. */
function roomsFor(exercise: Exercise, { systems, figures, scale }: ScoreLayout, marks: Reach[]): Room[] {
  const { hands, events } = exercise,
    label = LABEL / scale;
  return systems.map(({ top, bottom }, system) => {
    const reaches = marks.filter(m => m.system === system);
    for (const [index, figure] of figures) {
      if (figure.system !== system) continue;
      const above = goesAbove(events[index]),
        first = hands.length < 2 || figure.hand === 'right';
      const staffTop = first ? top / scale : bottom / scale - STAFF,
        x = figure.x / scale,
        place = { hand: figure.hand, system, x1: x - 8, x2: x + 8 };
      reaches.push(
        { ...place, above: true, by: staffTop - figure.top / scale + (above ? label : 0) },
        { ...place, above: false, by: figure.bottom / scale - staffTop - STAFF + (above ? 0 : label) },
      );
    }
    const side = (hand: ReadingHand, above: boolean) =>
      reaches.filter(m => m.hand === hand && m.above === above);
    const farthest = (list: Reach[]) => Math.max(0, ...list.map(m => m.by));
    const over = side('left', true);
    return {
      head: Math.max(HEADROOM, farthest(side(hands[0], true)) + 6),
      gap: Math.max(
        PRINTED_GAP,
        ...side('right', false).flatMap(low =>
          over.filter(high => high.x1 < low.x2 && high.x2 > low.x1).map(high => low.by + high.by + 6),
        ),
      ),
      foot: Math.max(FOOTROOM, farthest(side(hands[hands.length - 1], false)) + 6),
    };
  });
}

/**
 * Draws the exercise as SVG in `host`, breaking the lines to fit `width` CSS pixels. A printed piece may need more
 * room between its staves than usual; that is only known once it is drawn, and then it is drawn again.
 */
export function drawScore(
  host: HTMLDivElement,
  exercise: Exercise,
  width: number,
  rooms?: Room[],
): ScoreLayout {
  host.replaceChildren();
  const { hands, printed } = exercise;
  const measures = measuresOf(exercise);
  const compound = !printed && meters[exercise.meter].beat === 6;
  const pair = hands.length === 2;
  const left = pair ? 20 : 4;
  /** The meter is written at the start and wherever it changes. */
  const meterAt = (bar: number) =>
    bar === 0 || measures[bar].meter !== measures[bar - 1].meter ? measures[bar].meter : null;

  /** A clef that changes with the bar line is announced before it. */
  const endClef = (hand: ReadingHand, bar: number) => {
    const next = measures[bar + 1];
    if (!next) return null;
    const clef = clefAt(exercise, hand, next.tick);
    return clef !== clefAt(exercise, hand, next.tick - 0.1) ? clef : null;
  };

  const bars = measures.map(({ tick, ticks: barTicks, meter }, bar) => {
    const formatter = new Formatter();
    const [numerator, denominator] = meter.split('/').map(Number);
    const parts = hands.flatMap((hand, row) => {
      const all = exercise.events
        .map((event, index) => ({ event, index }))
        .filter(({ event }) => event.hand === hand && event.tick >= tick && event.tick < tick + barTicks);
      const lower = all.filter(({ event }) => event.part === 'lower');
      const lines = lower.length ? [all.filter(e => !lower.includes(e)), lower] : [all];
      const staff = lines.map(events => {
        const notes = events.map(({ event }) => {
          const others = all.flatMap(o =>
            event.part && o.event.part !== event.part ? o.event.pitches.map(p => p.step) : [],
          );
          const note = staveNote(event, clefAt(exercise, hand, event.tick), barTicks, others);
          if (note instanceof StaveNote) addMarks(event, note);
          return note;
        });
        const tuplets = tripletsOf(events.map(e => e.event)).map(
          ([from, to]) =>
            new Tuplet(notes.slice(from, to), { numNotes: 3, notesOccupied: 2, bracketed: true }),
        );
        const voice = new Voice({ numBeats: numerator, beatValue: denominator })
          .setMode(Voice.Mode.SOFT)
          .addTickables(notes);
        return { hand, row, events, notes, tuplets, voice };
      });
      if (exercise.printed)
        // The signs of the book, courtesy ones included, and the clefs that change inside the bar.
        for (const { events, notes } of staff)
          events.forEach(({ event }, n) => {
            const note = notes[n];
            // The first sign goes beside the heads and the next ones farther out: from the right head to the left.
            for (let p = event.pitches.length - 1; p >= 0; p--) {
              const { alter, sign } = event.pitches[p];
              if (sign) note.addModifier(new Accidental(signOf(alter) || 'n'), p);
            }
            const change = exercise.printed!.clefChanges.find(
              c => c.hand === hand && c.tick === event.tick && c.tick > tick,
            );
            if (change && event.part !== 'lower')
              note.addModifier(new NoteSubGroup([new ClefNote(change.clef, 'small')]), 0);
          });
      else Accidental.applyAccidentals([staff[0].voice], exercise.key);
      formatter.joinVoices(staff.map(s => s.voice));
      return staff.map(line => {
        const beams = Beam.generateBeams(
          line.notes,
          printed
            ? {
                groups: beamGroups(
                  line.events.map(e => e.event),
                  tick,
                  meter,
                ),
                maintainStemDirections: line.events.some(e => e.event.part),
              }
            : { groups: [new Fraction(compound ? 3 : 1, compound ? 8 : 4)] },
        );
        for (const tuplet of line.tuplets) {
          const notes = tuplet.getNotes() as StaveNote[];
          tuplet.setBracketed(!notes.every(note => note.hasBeam()));
          // Over the stems that go up, under the ones that go down.
          tuplet.setTupletLocation(notes.some(note => note.getStemDirection() === Stem.UP) ? 1 : -1);
        }
        return { ...line, beams };
      });
    });
    const need = formatter.preCalculateMinTotalWidth(parts.map(p => p.voice));
    // Signs that take room inside the line: a new meter and the dots of a repetition.
    const signs =
      (bar && meterAt(bar) ? 26 : 0) +
      (measures[bar].repeatFrom ? 18 : 0) +
      (bar && measures[bar].signature ? 12 * Math.max(1, measures[bar].signature!.length) + 8 : 0) +
      (hands.some(hand => endClef(hand, bar)) ? 24 : 0);
    // Two half notes alone in a bar need more air than their heads.
    const columns = new Set(parts.flatMap(p => p.events.map(e => e.event.tick))).size;
    return { formatter, parts, need: Math.max(columns > 1 ? 92 : 62, need * 1.1 + 20) + signs };
  });

  /** The staff of a bar; the first one of a line has the clef and the signature. */
  const newStave = (hand: ReadingHand, bar: number, first: boolean, x: number, y: number, w: number) => {
    const stave = new Stave(x, y, w),
      { tick, signature } = measures[bar],
      clef = clefAt(exercise, hand, tick);
    const addSigns = (signs: Pitch[], cancel = false) =>
      new KeySignature('C')
        .setOrdered(
          signs.map(({ step, alter }) => {
            const [letter, octave] = signPlaces[`${letters[letterOf(step)]}${signOf(alter)}`].split('/');
            const place =
              letters.indexOf(letter.toUpperCase() as (typeof letters)[number]) + Number(octave) * 7;
            // Half lines from the top of the staff, whose upper line is F5 or, two octaves lower, A3.
            return {
              type: cancel ? 'n' : signOf(alter),
              line: clef === 'treble' ? (38 - place) / 2 : (26 - (place - 14)) / 2,
            };
          }),
        )
        .addToStave(stave);
    if (first) stave.addClef(clef);
    if (!exercise.printed) {
      if (first) stave.addKeySignature(exercise.key);
    } else {
      const now = signatureAt(exercise, tick);
      if (bar && signature && !now.length) addSigns(signatureAt(exercise, tick - 0.1), true);
      else if (now.length && (first || signature)) addSigns(now);
    }
    const time = meterAt(bar);
    if (time) stave.addTimeSignature(time);
    return stave;
  };
  const headers: number[] = [];
  /** Room for the clef and the signs of a line that starts with this bar. */
  const header = (bar: number) =>
    (headers[bar] ??= Math.max(...hands.map(hand => newStave(hand, bar, true, 0, 0, 500).getNoteStartX())));
  /** First bar of each line, with at most `size` bars per line and about the same number on all of them. */
  const linesOf = (size: number) => {
    const count = Math.ceil(bars.length / size);
    return Array.from({ length: count }, (_, i) => Math.ceil((i * bars.length) / count));
  };
  const barsPerLine = (scale: number) =>
    (printed ? [6, 5, 4, 3, 2, 1] : [4, 2, 1]).find(size =>
      linesOf(size).every((from, i, starts) => {
        const need = bars.slice(from, starts[i + 1]).reduce((sum, b) => sum + b.need, 0);
        return need + header(from) <= width / scale - 6 - left;
      }),
    ) ?? 1;
  // Slightly smaller notes are better than one bar per line.
  const size = width < 520 ? 0.85 : width < 900 ? 1.05 : 1.25;
  const scale = [size, size * 0.88, size * 0.78].find(s => s > 0.78 && barsPerLine(s) > 1) ?? size;
  const starts = linesOf(barsPerLine(scale)),
    right = width / scale - 6;

  const usual = { head: HEADROOM, gap: printed ? PRINTED_GAP : GAP, foot: FOOTROOM };
  /** From the top of a line to the next one. */
  let height = 0;
  const lines = starts.map((_, system) => {
    const { head, gap, foot } = rooms?.[system] ?? usual,
      from = height,
      bottom = from + head + STAFF + (pair ? gap + STAFF : 0);
    height = bottom + foot;
    return { from, top: from + head, gap, bottom, to: height };
  });
  height = Math.ceil(height * scale);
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
  const drawn = new Map<number, { note: StaveNote; system: number }>(),
    columns = new Map<number, { x: number; system: number }>();
  lines.forEach(({ top, gap, bottom, ...band }, system) => {
    const from = starts[system],
      line = bars.slice(from, starts[system + 1]);
    const lead = header(from);
    const share = (right - left - lead) / line.reduce((sum, b) => sum + b.need, 0);
    layout.systems.push({
      top: top * scale,
      bottom: bottom * scale,
      from: band.from * scale,
      to: band.to * scale,
    });
    let x = left;
    line.forEach(({ formatter, parts, need }, i) => {
      const bar = from + i,
        last = bar === bars.length - 1,
        { tick, ticks: barTicks, repeatFrom, repeatTo } = measures[bar];
      const w = need * share + (i ? 0 : lead);
      const staves = hands.map((hand, row) => {
        // Stave positions include VexFlow's own 40 units above the first line.
        const stave = newStave(hand, bar, i === 0, x, top - 40 + row * (STAFF + gap), w);
        const clef = endClef(hand, bar);
        if (clef) stave.addEndClef(clef, 'small');
        return stave;
      });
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
        Math.min(...staves.map(stave => stave.getNoteEndX())) - noteX - Stave.defaultPadding,
      );
      clearDots(parts);
      for (const part of parts) {
        part.voice.draw(context, staves[part.row]);
        for (const beam of part.beams) beam.setContext(context).draw();
        for (const tuplet of part.tuplets) tuplet.setContext(context).draw();
        part.events.forEach(({ event, index }, n) => {
          const note = part.notes[n];
          if (!(note instanceof StaveNote)) return;
          drawn.set(index, { note, system });
          const center = (note.getAbsoluteX() + note.getGlyphWidth() / 2) * scale;
          // The rest of a whole bar is centred, but what is written with it starts with the bar.
          const centred = !event.pitches.length && event.ticks === barTicks;
          columns.set(index, { x: centred ? noteX * scale + 12 : center, system });
          if (event.pitches.length || event.ticks !== barTicks)
            layout.anchors.push({ tick: event.tick, x: center, system });
          const figure = note.getSVGElement(),
            heads = figure?.querySelectorAll('.vf-notehead');
          // A clef drawn with the note (SMuFL clefs are U+E050 to U+E07F) does not take the colour of its result.
          for (const text of figure?.querySelectorAll('.vf-notehead text') ?? [])
            if (/[\uE050-\uE07F]/.test(text.textContent)) figure!.append(text);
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
            // The heads reach half a space beyond their line.
            const ys = [topY, baseY, ...note.getYs().flatMap(y => [y - 5, y + 5])].filter(Number.isFinite);
            // Accents are outside the staff, and so is whatever is written next to them.
            const { above, below } = outerRoom(event);
            // A dot or a dash goes beside the head, or outside with two parts.
            const beside = event.marks?.some(mark => mark === 'staccato' || mark === 'tenuto') ? 11 : 0,
              over = event.part ? goesAbove(event) : note.getStemDirection() === Stem.DOWN;
            const staffTop = top + part.row * (STAFF + gap);
            // The number of a triplet is on the side of the stems.
            const number = event.triplet ? 21 : 0,
              stemUp = note.getStemDirection() === Stem.UP;
            layout.figures.set(index, {
              x: center,
              top:
                ((above ? Math.min(...ys, staffTop) - above : Math.min(...ys)) -
                  (over ? beside : 0) -
                  (stemUp ? number : 0)) *
                scale,
              bottom:
                ((below ? Math.max(...ys, staffTop + STAFF) + below : Math.max(...ys)) +
                  (over ? 0 : beside) +
                  (stemUp ? 0 : number)) *
                scale,
              hand: part.hand,
              system,
            });
          }
        });
      }
      layout.bars.push({ system, x: x * scale, noteX: noteX * scale, end: (x + w) * scale });
      layout.anchors.push({ tick: tick + barTicks, x: (x + w) * scale, system });
      x += w;
    });
  });
  exercise.events.forEach((event, index) => {
    event.pitches.forEach((pitch, p) => {
      if (!event.tied && !pitch.held) return;
      const source = tieSource(exercise, index, pitch),
        from = source && drawn.get(source.index),
        to = drawn.get(index)!;
      if (!from) return;
      const tie = (firstNote: StaveNote | null, lastNote: StaveNote | null) => {
        const curve = new StaveTie({
          firstNote,
          lastNote,
          firstIndexes: [source.pitch],
          lastIndexes: [p],
        });
        const part = event.part ?? exercise.events[source.index].part;
        // In a chord the ties open outwards.
        if (part) curve.setDirection(part === 'upper' ? Stem.DOWN : Stem.UP);
        else if (event.pitches.length > 1)
          curve.setDirection(p * 2 < event.pitches.length ? Stem.UP : Stem.DOWN);
        curve.setContext(context).draw();
      };
      if (from.system === to.system) tie(from.note, to.note);
      else {
        tie(from.note, null);
        tie(null, to.note);
      }
    });
  });
  if (printed) {
    const reaches: Reach[] = [];
    drawMarks(context, exercise, layout, columns, reaches);
    if (!rooms) {
      const needed = roomsFor(exercise, layout, reaches);
      if (needed.some(n => n.head > HEADROOM || n.gap > PRINTED_GAP || n.foot > FOOTROOM))
        return drawScore(host, exercise, width, needed);
    }
  }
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
