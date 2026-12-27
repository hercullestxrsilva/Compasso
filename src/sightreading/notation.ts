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
  GraceNote,
  GraceNoteGroup,
  KeySignature,
  ModifierPosition,
  Note,
  NoteSubGroup,
  Ornament,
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
import { chordText, letterOf, letters, octaveOf, type Pitch } from './music';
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
  0.5: ['32', 0],
  1: ['16', 0],
  1.5: ['16', 1],
  2: ['8', 0],
  3: ['8', 1],
  3.5: ['8', 2],
  4: ['q', 0],
  6: ['q', 1],
  7: ['q', 2],
  8: ['h', 0],
  12: ['h', 1],
  14: ['h', 2],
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
/** The number of a tuplet: its middle and the edge that whatever goes outside it has to clear, in staff units. */
interface TupletNumber {
  hand: ReadingHand;
  above: boolean;
  system: number;
  x: number;
  edge: number;
}
/** "8va", as drawn in scores (SMuFL). */
const OTTAVA = '\uE511';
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
  staccatissimo: 'av',
  tenuto: 'a-',
  accent: 'a>',
  marcato: 'a^',
  fermata: 'a@a',
};
/** Room of the marks written next to the head. */
const besideHead: Partial<Record<Mark, number>> = { staccato: 11, staccatissimo: 16, tenuto: 11 };
/** The side of the staff that belongs to an event: with two parts, each has its own. */
const goesAbove = (event: ReadingEvent) => (event.part ? event.part === 'upper' : event.hand === 'right');
/** Room taken by the marks that go outside the staff, one over the other. */
function outerRoom(event: ReadingEvent) {
  const room = { above: 0, below: 0 };
  for (const mark of event.marks ?? [])
    if (mark === 'fermata') room[event.part === 'lower' ? 'below' : 'above'] += 24;
    else if (mark === 'accent' || mark === 'marcato') room[goesAbove(event) ? 'above' : 'below'] += 15;
  if (event.trill || event.mordent) room.above += TRILL_ROOM;
  return room;
}

const signOf = (alter: number) => (alter > 0 ? '#' : 'b').repeat(Math.abs(alter));
/** Where a pitch is written: under an 8va line, an octave below its sound. */
const placeOf = (event: ReadingEvent, step: number) => step - 7 * (event.octave ?? 0);
/** Room of a small note with its stem and of the sign of a trill. */
const GRACE_STEM = 24,
  TRILL_ROOM = 22;

/** Length of the figure on the page: in a tuplet it lasts less than it says. */
const writtenTicks = ({ ticks, tuplet }: ReadingEvent) =>
  tuplet ? (ticks * tuplet.notes) / tuplet.time : ticks;

/** The figure in VexFlow. `others` are the notes of the other part of the staff, that a rest has to clear. */
function staveNote(event: ReadingEvent, clef: Clef, whole: boolean, others: number[]) {
  const wholeBar = !event.pitches.length && !event.hidden && whole;
  const [duration, dots] = wholeBar
    ? (['w', 0] as const)
    : durations[Math.round(writtenTicks(event) * 2) / 2];
  if (event.hidden) return new GhostNote({ duration, dots });
  if (!event.pitches.length) {
    // The rests of two parts make room for each other.
    const shift = event.part === 'upper' ? 2 : event.part === 'lower' ? -4 : 0;
    let step = (clef === 'treble' ? 34 : 22) + (wholeBar ? 2 : 0) + shift;
    // VexFlow moves the short rests; the centred one goes over or under the whole bar, always on a line.
    if (wholeBar && others.length)
      if (event.part === 'upper') while (step < Math.max(...others) + 3) step += 2;
      else while (step > Math.min(...others) - 3) step -= 2;
    const rest = new StaveNote({
      keys: [`${letters[letterOf(step)].toLowerCase()}/${octaveOf(step)}`],
      duration: `${duration}r`,
      dots,
      clef,
      alignCenter: wholeBar,
    });
    for (let i = 0; i < dots; i++) Dot.buildAndAttach([rest], { all: true });
    return rest;
  }
  const keyOf = ({ step, alter }: Pitch) =>
    `${letters[letterOf(step)].toLowerCase()}${signOf(alter)}/${octaveOf(placeOf(event, step))}`;
  const note = new StaveNote({
    keys: event.pitches.map(keyOf),
    duration,
    dots,
    clef,
    ...(event.part ? { stemDirection: event.part === 'upper' ? Stem.UP : Stem.DOWN } : { autoStem: true }),
  });
  for (let i = 0; i < dots; i++) Dot.buildAndAttach([note], { all: true });
  if (event.graces) {
    const small = event.graces.map(pitch => {
      const grace = new GraceNote({
        keys: [keyOf(pitch)],
        duration: event.graces!.length > 1 ? '16' : '8',
        clef,
        slash: event.graces!.length === 1,
      });
      if (pitch.sign) grace.addModifier(new Accidental(signOf(pitch.alter) || 'n'), 0);
      return grace;
    });
    note.addModifier(new GraceNoteGroup(small, true).beamNotes(), 0);
  }
  if (event.trill) note.addModifier(new Ornament('tr'), event.pitches.length - 1);
  // The sign with a line across it: in VexFlow, "mordent" is the short trill, without the line.
  if (event.mordent) note.addModifier(new Ornament('mordentInverted'), event.pitches.length - 1);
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
    const small = mark in besideHead;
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

/** Ranges of the figures that share the number of a tuplet. */
function tupletsOf(events: ReadingEvent[]) {
  const groups: { from: number; to: number; notes: number; time: number }[] = [];
  let from = -1,
    ticks = 0,
    shortest = 0;
  events.forEach((event, i) => {
    if (!event.tuplet) return;
    if (from < 0) [from, ticks, shortest] = [i, 0, Infinity];
    const { notes, time } = event.tuplet;
    ticks += event.ticks;
    shortest = Math.min(shortest, writtenTicks(event));
    // Three of the six notes of a sextuplet also fill a plain figure: the group ends when it is complete.
    if (Math.abs(ticks - Math.round(ticks)) > 0.01 || ticks < time * shortest - 0.01) return;
    groups.push({ from, to: i + 1, notes, time });
    from = -1;
  });
  return groups;
}

/** The number of a tuplet goes over the stems that go up and under the ones that go down. */
const isOverStems = (notes: Note[]) => notes.some(note => note.getStemDirection() === Stem.UP);

/** What is left of the groups of a bar after its first ticks, when a repeat sign divides it. */
function groupsFrom(into: number, groups: Fraction[]) {
  let end = 0;
  return groups.flatMap(group => {
    const size = (group.numerator * 16) / group.denominator;
    end += size;
    return end <= into ? [] : [end - size >= into ? group : new Fraction(end - into, 16)];
  });
}
/** How eighths are joined in a bar of a book: by half bars when nothing is shorter or longer in them. */
function beamGroups(events: ReadingEvent[], tick: number, meter: string) {
  const [numerator, denominator] = meter.split('/').map(Number);
  const quick = (from: number, size: number) => {
    const inside = events.filter(e => e.tick - tick >= from && e.tick - tick < from + size);
    return inside.length > 0 && inside.every(e => e.ticks === 0.5);
  };
  if (denominator === 8 && numerator % 3 === 0)
    // Runs of 32nds are joined by eighths, or nobody could count them.
    return Array.from({ length: numerator / 3 }, (_, i) =>
      quick(i * 6, 6) ? Array.from({ length: 3 }, () => new Fraction(1, 8)) : [new Fraction(3, 8)],
    ).flat();
  const bar = (numerator * 16) / denominator,
    size = meter === '3/4' ? 12 : 8;
  const groups: Fraction[] = [];
  for (let from = 0; from < bar; from += size) {
    const inside = events.filter(e => e.tick - tick >= from && e.tick - tick < from + size);
    const plain = from + size <= bar && inside.every(e => e.ticks === 2 && e.pitches.length);
    if (plain) groups.push(new Fraction(size / 4, 4));
    else
      for (let at = from; at < Math.min(bar, from + size); at += 4)
        if (quick(at, 4)) groups.push(new Fraction(1, 8), new Fraction(1, 8));
        else groups.push(new Fraction(1, 4));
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
  { figures, bars, systems, scale, width }: ScoreLayout,
  columns: ReadonlyMap<number, { x: number; system: number }>,
  numbers: TupletNumber[],
  reaches: Reach[],
) {
  const pair = exercise.hands.length === 2;
  const staffOf = (hand: ReadingHand, system: number) => {
    const { top, bottom } = systems[system];
    const upper = !pair || hand === 'right';
    const from = upper ? top / scale : bottom / scale - STAFF;
    return { top: from, bottom: from + STAFF };
  };
  const slurs: Reach[] = [];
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
    /** With two parts on a staff, the finger is on the side of the slur. */
    const fingerAt = (index: number) =>
      !!exercise.events[index].finger && goesAbove(exercise.events[index]) === side < 0;
    const beyondFinger = (index: number) => {
      const staff = staffOf(hand, figures.get(index)!.system);
      // Between the staves the finger is next to its figure; outside them it is off the staff too.
      const outer = side < 0 === (hand === 'right');
      const from = outer
        ? (side > 0 ? Math.max : Math.min)(edge(index), side > 0 ? staff.bottom : staff.top)
        : edge(index);
      return from + (side * LABEL) / scale;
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
      let x1 = system === first ? figures.get(ends[0])!.x / scale : line[0].noteX / scale - 8,
        x2 = system === last ? figures.get(ends[1])!.x / scale : line[line.length - 1].end / scale - 3;
      // The arc starts beside a finger, not across it.
      if (x2 - x1 > 40) {
        if (system === first && fingerAt(ends[0])) x1 += 7;
        if (system === last && fingerAt(ends[1])) x2 -= 7;
      }
      const [y1, y2] = ends.map(i => (side > 0 ? Math.max : Math.min)(edge(i) + side * 3, nearest));
      // Long arcs rise near their ends, like the engraved ones, and then run almost flat.
      const reach = Math.min((x2 - x1) / 4, 60);
      const weights = (t: number) => [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      const at = (t: number, ...points: number[]) =>
        weights(t).reduce((sum, weight, i) => sum + weight * points[i], 0);
      /** Where the arc passes over what is under it, and how far out it has to be there. */
      const under = [
        ...inside
          .filter(([i]) => !ends.includes(i))
          .map(([i, f]) => ({ x: f.x / scale, y: fingerAt(i) ? beyondFinger(i) : edge(i) })),
        ...numbers
          .filter(n => n.hand === hand && n.system === system && n.above === side < 0 && n.x > x1 && n.x < x2)
          .map(n => ({ x: n.x, y: n.edge })),
      ].map(({ x, y }) => {
        let [low, high] = [0, 1];
        for (let step = 0; step < 12; step++) {
          const t = (low + high) / 2;
          if (at(t, x1, x1 + reach, x2 - reach, x2) < x) low = t;
          else high = t;
        }
        return { t: low, y: y + side * 4 };
      });
      // How far out its four points go: the bend first and, for what is close to an end, that end too.
      const base = Math.min(12, 7 + (x2 - x1) / 45),
        out = [0, base, base, 0];
      const point = (i: number) => (i < 2 ? y1 : y2) + out[i] * side;
      for (let pass = 0; pass < 40; pass++)
        for (const { t, y } of under) {
          const missing = (y - at(t, point(0), point(1), point(2), point(3))) * side;
          if (missing <= 0.1) continue;
          const pull = weights(t).map((weight, i) => (i % 3 ? (out[i] < 40 ? weight : 0) : weight / 4));
          const total = weights(t).reduce((sum, weight, i) => sum + weight * pull[i], 0);
          pull.forEach((share, i) => (out[i] += (missing * share) / total));
        }
      const [from, bend1, bend2, to] = [0, 1, 2, 3].map(point);
      context.beginPath();
      context.moveTo(x1, from);
      context.bezierCurveTo(x1 + reach, bend1, x2 - reach, bend2, x2, to);
      context.bezierCurveTo(x2 - reach, bend2 + 2 * side, x1 + reach, bend1 + 2 * side, x1, from);
      context.closePath();
      context.fill();
      // Piece by piece: a sign may go close to the ends of an arc whose middle is far out.
      const pieces = Math.max(1, Math.ceil((x2 - x1) / 30));
      for (let piece = 0; piece < pieces; piece++) {
        const [a, b] = [piece / pieces, (piece + 1) / pieces];
        const ys = [a, (a + b) / 2, b].map(t => at(t, from, bend1, bend2, to));
        const peak = Math[side > 0 ? 'max' : 'min'](...ys) + side * 2;
        const slur = {
          hand,
          above: side < 0,
          system,
          x1: at(a, x1, x1 + reach, x2 - reach, x2),
          x2: at(b, x1, x1 + reach, x2 - reach, x2),
          by: side > 0 ? peak - staff.bottom : staff.top - peak,
        };
        reaches.push(slur);
        slurs.push(slur);
      }
    }
  }
  context.save();
  exercise.events.forEach((event, index) => {
    const column = columns.get(index);
    if (!event.dynamic || !column) return;
    const signs = [...event.dynamic].map(c => dynamicSigns[c]),
      text = signs.every(Boolean) ? signs.join('') : event.dynamic;
    if (text !== event.dynamic) context.setFont('Bravura', 28);
    else context.setFont('Georgia, serif', 13, 'normal', 'italic');
    const staff = staffOf(event.hand, column.system),
      long = context.measureText(text).width,
      // A text at the end of the line stops before the bar line, instead of leaving the page.
      x1 = Math.min(column.x / scale - 12, width / scale - long - 20),
      x2 = x1 + long;
    // What the sign has to clear: the figures of both parts and the finger written under the lower one.
    const near = [...figures].filter(
      ([, f]) =>
        f.hand === event.hand && f.system === column.system && f.x / scale > x1 - 8 && f.x / scale < x2 + 8,
    );
    const right = event.hand === 'right';
    /** The slurs that share the side of the sign. */
    const arcs = slurs.filter(
      s => s.hand === event.hand && s.above !== right && s.system === column.system && s.x1 < x2 && s.x2 > x1,
    );
    const lowest = Math.max(
      ...(right ? arcs.map(s => staff.bottom + s.by - 6) : []),
      ...near.map(([i, f]) => {
        const { part, finger } = exercise.events[i];
        return (f.bottom + (part === 'lower' && finger ? LABEL : 0)) / scale;
      }),
    );
    const highest = Math.min(
      ...(right ? [] : arcs.map(s => staff.top - s.by + 4)),
      ...near.map(([i, f]) => {
        const { part, finger } = exercise.events[i];
        return (f.top - (part === 'upper' && finger ? LABEL : 0)) / scale;
      }),
    );
    // Each hand on its side of the gap: both may have a sign on the same beat.
    const y = right ? Math.max(staff.bottom + 38, lowest + 22) : Math.min(staff.top - 18, highest - 10);
    reaches.push({
      hand: event.hand,
      above: !right,
      system: column.system,
      x1,
      x2,
      by: right ? y + 6 - staff.bottom : staff.top - y + 16,
    });
    context.fillText(text, x1, y);
  });
  context.restore();
}

/** The top of a figure, with the finger that is written over it. */
function topOf(event: ReadingEvent, figure: { top: number }, staffTop: number, scale: number) {
  // The finger is over the staff, even when the note is not.
  const finger = event.finger && goesAbove(event);
  return finger ? Math.min(figure.top / scale, staffTop) - LABEL / scale : figure.top / scale;
}

/** The 8va lines: over the staff and over everything that is written on it. */
function drawOctaves(
  context: RenderContext,
  exercise: Exercise,
  { figures, systems, scale }: ScoreLayout,
  columns: ReadonlyMap<number, { x: number; system: number }>,
  reaches: Reach[],
) {
  const pair = exercise.hands.length === 2;
  for (const hand of exercise.hands) {
    const mine = exercise.events
      .map((event, index) => ({ event, index, column: columns.get(index) }))
      .filter(({ event, column }) => event.hand === hand && column)
      .sort((a, b) => a.event.tick - b.event.tick);
    /** Figures under the same line, one group for each line of the page. */
    const runs: (typeof mine)[] = [];
    mine.forEach((item, i) => {
      if (!item.event.octave) return;
      const before = mine[i - 1];
      if (before?.event.octave && before.column!.system === item.column!.system) runs.at(-1)!.push(item);
      else runs.push([item]);
    });
    for (const run of runs) {
      const { system } = run[0].column!;
      const staffTop = (!pair || hand === 'right' ? systems[system].top : systems[system].bottom) / scale;
      const top = !pair || hand === 'right' ? staffTop : staffTop - STAFF;
      const xs = run.map(({ column }) => column!.x / scale);
      const x1 = Math.min(...xs) - 10,
        x2 = Math.max(...xs) + 10;
      const highest = Math.min(
        top,
        ...run.map(({ event, index }) => {
          const figure = figures.get(index);
          return figure ? topOf(event, figure, top, scale) : top;
        }),
        ...reaches
          .filter(r => r.hand === hand && r.above && r.system === system && r.x1 < x2 && r.x2 > x1)
          .map(r => top - r.by),
      );
      const y = highest - 9;
      context.save();
      context.setFont('Bravura', 24);
      context.fillText(OTTAVA, x1, y + 5);
      context.setLineDash([4, 3]);
      context.setLineWidth(1);
      context.beginPath();
      context.moveTo(x1 + 24, y);
      context.lineTo(x2, y);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.moveTo(x2, y - 0.5);
      context.lineTo(x2, y + 7);
      context.stroke();
      context.restore();
      reaches.push({ hand, above: true, system, x1, x2, by: top - y + 14 });
    }
  }
}

/** Size of the chord symbols, and the room of one before it can be measured. */
const CHORD_SIZE = 15,
  CHORD_GAP = 6;
const chordRoom = (symbol: string) => symbol.length * 0.75 * CHORD_SIZE + 14;
/** The chord symbols: on one line over the upper staff, clear of everything that is written on it. */
function drawChords(
  context: RenderContext,
  { hands: [hand], events, printed }: Exercise,
  layout: ScoreLayout,
  columns: ReadonlyMap<number, { x: number; system: number }>,
  reaches: Reach[],
) {
  const { figures, systems, scale, width } = layout;
  context.save();
  context.setFont('Arial, sans-serif', CHORD_SIZE, 'bold');
  const placed = (printed?.chords ?? []).map(({ tick, symbol }) => {
    const text = chordText(symbol),
      long = context.measureText(text).width;
    // Over the first note of its instant, or between the notes around it.
    const notes = events.flatMap((e, i) => (e.tick === tick && columns.get(i)) || []);
    const { x, system } = notes.length
      ? notes.reduce((a, b) => (b.x < a.x ? b : a))
      : positionAt(layout, tick);
    return { text, system, x1: x / scale - 7, long };
  });
  // On a narrow page a long one moves its neighbours a little, instead of touching them.
  placed.forEach((c, i) => {
    const before = placed[i - 1];
    if (before?.system === c.system) c.x1 = Math.max(c.x1, before.x1 + before.long + CHORD_GAP);
  });
  for (let i = placed.length - 1; i >= 0; i--) {
    const c = placed[i],
      after = placed[i + 1];
    const end = after?.system === c.system ? after.x1 - CHORD_GAP : width / scale - 4;
    c.x1 = Math.min(c.x1, end - c.long);
  }
  systems.forEach(({ top: staff }, system) => {
    const top = staff / scale,
      mine = placed.filter(c => c.system === system);
    if (!mine.length) return;
    const under = (x1: number, x2: number) => mine.some(c => c.x1 - 4 < x2 && c.x1 + c.long + 4 > x1);
    const highest = Math.min(
      top,
      // Room for the name or the finger of the note, too.
      ...[...figures.values()]
        .filter(f => f.hand === hand && f.system === system && under(f.x / scale - 8, f.x / scale + 8))
        .map(f => (Math.min(f.top, staff) - LABEL) / scale),
      ...reaches
        .filter(r => r.hand === hand && r.above && r.system === system && under(r.x1, r.x2))
        .map(r => top - r.by),
    );
    const y = highest - 8;
    for (const { text, x1, long } of mine) {
      context.fillText(text, x1, y);
      reaches.push({ hand, above: true, system, x1, x2: x1 + long, by: top - y + CHORD_SIZE });
    }
  });
  context.restore();
}

/** The brackets of the first and the second time: over the upper staff and over everything that is written on it. */
function drawEndings(
  context: RenderContext,
  { hands: [hand], events, printed }: Exercise,
  { figures, systems, bars, scale }: ScoreLayout,
  reaches: Reach[],
) {
  const { measures } = printed!;
  measures.forEach(({ ending }, first) => {
    if (!ending) return;
    // The second one stays open: the page does not say where it ends.
    const last = ending === 1 ? measures.findIndex((m, i) => i >= first && m.repeatTo) : first;
    for (let from = first, to = first; from <= last; from = to = to + 1) {
      const { system } = bars[from];
      while (to < last && bars[to + 1].system === system) to++;
      const top = systems[system].top / scale,
        x1 = bars[from].x / scale + 1,
        x2 = bars[to].end / scale - 3;
      const y =
        Math.min(
          top,
          ...[...figures]
            .filter(([, f]) => f.hand === hand && f.system === system)
            .filter(([, f]) => f.x / scale > x1 && f.x / scale < x2)
            .map(([index, figure]) => topOf(events[index], figure, top, scale)),
          ...reaches
            .filter(r => r.hand === hand && r.above && r.system === system && r.x1 < x2 && r.x2 > x1)
            .map(r => top - r.by),
        ) - 18;
      context.save();
      context.setLineWidth(1);
      context.beginPath();
      if (from === first) {
        context.moveTo(x1, y + 14);
        context.lineTo(x1, y);
      } else context.moveTo(x1, y);
      context.lineTo(x2, y);
      if (ending === 1 && to === last) context.lineTo(x2, y + 14);
      context.stroke();
      context.setFont('Georgia, serif', 12);
      if (from === first) context.fillText(`${ending}.`, x1 + 5, y + 13);
      context.restore();
      reaches.push({ hand, above: true, system, x1, x2, by: top - y + 4 });
    }
  });
}

/** Notes, one after the other, that make a bar crowded. */
const RUN = 12;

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

/** Moves the notes of a bar apart, in the same proportion, until they fill the room. */
function spreadOut(formatter: Formatter, room: number) {
  const { list = [], map = {} } = formatter.getTickContexts() ?? {};
  const columns = list.map(tick => map[tick]),
    first = columns[0],
    last = columns[columns.length - 1];
  if (columns.length < 2) return;
  const from = first.getX(),
    stretch = (room - last.getWidth() - from) / (last.getX() - from);
  if (stretch > 1) for (const column of columns) column.setX(from + (column.getX() - from) * stretch);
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

  /** Whether a rest with this length has the whole bar for itself; half of a divided bar is not one. */
  const isWhole = (bar: number, length: number) =>
    length === measures[bar].ticks && !measures[bar].into && !measures[bar + 1]?.into;

  const bars = measures.map(({ tick, ticks: barTicks, meter, into = 0 }, bar) => {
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
            event.part && o.event.part !== event.part
              ? o.event.pitches.map(p => placeOf(o.event, p.step))
              : [],
          );
          return staveNote(event, clefAt(exercise, hand, event.tick), isWhole(bar, event.ticks), others);
        });
        const tuplets = tupletsOf(events.map(e => e.event)).map(
          group =>
            new Tuplet(notes.slice(group.from, group.to), {
              numNotes: group.notes,
              notesOccupied: group.time,
              bracketed: true,
              // Books write 6 and not 6:4.
              ratioed: false,
            }),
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
              const { alter, sign, step } = event.pitches[p];
              // Two voices on the same key share one sign: side by side, two flats read as a double flat.
              const shared =
                event.part === 'lower' &&
                all.some(
                  o =>
                    o.event.part !== 'lower' &&
                    o.event.tick === event.tick &&
                    o.event.pitches.some(q => q.sign && q.step === step && q.alter === alter),
                );
              if (sign && !shared) note.addModifier(new Accidental(signOf(alter) || 'n'), p);
            }
            const change = exercise.printed!.clefChanges.find(
              c => c.hand === hand && c.tick === event.tick && c.tick > tick,
            );
            if (change && event.part !== 'lower')
              note.addModifier(new NoteSubGroup([new ClefNote(change.clef, 'small')]), 0);
          });
      else Accidental.applyAccidentals([staff[0].voice], exercise.key);
      const beamed = staff.map(line => {
        const beams = Beam.generateBeams(
          line.notes,
          printed
            ? {
                groups: groupsFrom(
                  into,
                  beamGroups(
                    line.events.map(e => e.event),
                    tick - into,
                    meter,
                  ),
                ),
                maintainStemDirections: line.events.some(e => e.event.part),
              }
            : { groups: [new Fraction(compound ? 3 : 1, compound ? 8 : 4)] },
        );
        for (const tuplet of line.tuplets) {
          const notes = tuplet.getNotes() as StaveNote[];
          tuplet.setBracketed(!notes.every(note => note.hasBeam()));
          tuplet.setTupletLocation(isOverStems(notes) ? 1 : -1);
        }
        // A beam may turn the stems, and the small marks go on the other side of them.
        line.events.forEach(({ event }, n) => {
          const note = line.notes[n];
          if (note instanceof StaveNote) addMarks(event, note);
        });
        return { ...line, beams };
      });
      formatter.joinVoices(staff.map(s => s.voice));
      return beamed;
    });
    const need = formatter.preCalculateMinTotalWidth(parts.map(p => p.voice));
    // Signs that take room inside the line: a new meter and the dots of a repetition.
    const signs =
      (bar && meterAt(bar) ? 26 : 0) +
      (measures[bar].repeatFrom ? 18 : 0) +
      (measures[bar].repeatTo ? 12 : 0) +
      (bar && measures[bar].signature ? 12 * Math.max(1, measures[bar].signature!.length) + 8 : 0) +
      (hands.some(hand => endClef(hand, bar)) ? 24 : 0);
    // They come at equal distances: each one needs the room of the widest.
    const names = (printed?.chords ?? [])
      .filter(c => c.tick >= tick && c.tick < tick + barTicks)
      .map(c => chordRoom(c.symbol));
    const symbols = names.length * Math.max(0, ...names);
    // Two half notes alone in a bar need more air than their heads.
    const columns = new Set(parts.flatMap(p => p.events.map(e => e.event.tick))).size;
    /** Heads, signs and stems side by side: with less than this, notes are pushed out of the line. */
    const least = (formatter.getTickContexts()?.array ?? []).reduce((sum, c) => sum + c.getWidth(), 0);
    // VexFlow asks for about twice what a printed page gives to a long run of notes.
    const comfort = columns >= RUN ? Math.min(need * 1.1, least * 1.2) : need * 1.1;
    // A pickup is written at the end of its bar.
    const start = Math.min(...parts.flatMap(p => p.events.map(e => e.event.tick)));
    const isPart = !!into || !!measures[bar + 1]?.into;
    return {
      formatter,
      parts,
      /** One of the two parts of a bar divided by a repeat sign. */
      isPart,
      /** A pickup, at the start of the piece or after a repeat sign. */
      isShort: tick + barTicks - start <= (numerator * 16) / denominator / 2,
      need: Math.max(columns > 2 && isPart ? 116 : columns > 1 ? 92 : 62, comfort + 20, symbols) + signs,
      least: Math.max(least + Stave.defaultPadding, symbols) + signs + 6,
    };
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
  /** How much of the line these bars fill, up to 1: with the room that reads well, or with the least they take. */
  const fill = (from: number, to: number, scale: number, room: 'need' | 'least' = 'need') =>
    bars.slice(from, to).reduce((sum, b) => sum + b[room], 0) / (width / scale - 6 - left - header(from));
  /** First bar of each line, all of them with about the same number of bars; one a line when nothing else fits. */
  const evenLines = (scale: number) =>
    (printed ? [6, 5, 4, 3, 2] : [4, 2])
      .map(size => {
        const count = Math.ceil(bars.length / size);
        return Array.from({ length: count }, (_, i) => Math.ceil((i * bars.length) / count));
      })
      .find(starts => starts.every((from, i) => fill(from, starts[i + 1] ?? bars.length, scale) <= 1)) ??
    bars.map((_, bar) => bar);
  /** First bar of each line, as many bars as fit in each and with the emptiest line as full as possible. */
  const fullLines = (scale: number) => {
    /** The best way to break the bars before each one: lines, and how empty they are. */
    const best = [{ lines: 0, empty: 0, from: 0 }];
    for (let to = 1; to <= bars.length; to++)
      for (let from = to - 1; from >= Math.max(0, to - 6); from--) {
        const full = fill(from, to, scale);
        if (full > 1 && from < to - 1) break;
        const lines = best[from].lines + 1,
          empty = best[from].empty + Math.max(0, 1 - full) ** 2;
        const old = best[to];
        if (!old || lines < old.lines || (lines === old.lines && empty < old.empty))
          best[to] = { lines, empty, from };
      }
    const starts: number[] = [];
    for (let at = bars.length; at > 0; at = best[at].from) starts.unshift(best[at].from);
    return starts;
  };
  /** A pickup alone in its line, stretched from side to side, goes with the bar after it when both can fit. */
  const joinPickups = (starts: number[], scale: number) =>
    starts.filter(
      (from, i) =>
        !i ||
        !bars[from - 1].isShort ||
        starts[i - 1] !== from - 1 ||
        fill(from - 1, starts[i + 1] ?? bars.length, scale, 'least') > 1,
    );
  /** Regular lines are easier to follow, unless a crowded bar would make all of them short. */
  const linesAt = (scale: number) => {
    const even = evenLines(scale);
    if (!printed) return even;
    const full = fullLines(scale);
    return joinPickups(full.length < even.length * 0.8 ? full : even, scale);
  };
  // Slightly smaller notes are better than one bar per line.
  const size = width < 520 ? 0.85 : width < 900 ? 1.05 : 1.25;
  const scales = [size, size * 0.88, size * 0.78].filter(s => s > 0.78);
  const chosen = scales.find(s => bars.length / linesAt(s).length >= 1.5) ?? size;
  // A crowded bar alone in a narrow line: everything gets smaller until its notes fit.
  const scale = Math.min(
    chosen,
    ...linesAt(chosen).map((from, i, starts) => {
      const line = bars.slice(from, starts[i + 1]);
      return width / (6 + left + header(from) + line.reduce((sum, b) => sum + b.least, 0));
    }),
  );
  const starts = linesAt(scale),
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
    columns = new Map<number, { x: number; system: number }>(),
    numbers: TupletNumber[] = [],
    reaches: Reach[] = [];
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
    line.forEach(({ formatter, parts, need, isPart }, i) => {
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
      const room = Math.min(...staves.map(stave => stave.getNoteEndX())) - noteX - Stave.defaultPadding;
      formatter.format(
        parts.map(p => p.voice),
        room,
      );
      // VexFlow keeps for the end of the bar the room that its notes need when they are few.
      if (isPart) spreadOut(formatter, room - 10);
      clearDots(parts);
      for (const part of parts) {
        // The beams set the length of the stems, and the marks over the stems are drawn with the notes.
        for (const note of part.notes) {
          note.setStave(staves[part.row]);
          // VexFlow also moves a clef inside the bar back by the dots after the note, those of the other hand included.
          for (const clef of note.getModifiersByType(NoteSubGroup.CATEGORY))
            clef.setSpacingFromNextModifier(note.getTickContext().getMetrics().modRightPx);
        }
        for (const beam of part.beams) beam.postFormat();
        part.voice.draw(context, staves[part.row]);
        const staffTop = top + part.row * (STAFF + gap);
        for (const beam of part.beams) {
          beam.setContext(context).draw();
          const notes = beam.getNotes(),
            ends = [notes[0], notes[notes.length - 1]],
            above = isOverStems(notes);
          const ys = ends.map(note => (note as StaveNote).getStemExtents().topY);
          reaches.push({
            hand: part.hand,
            above,
            system,
            x1: ends[0].getAbsoluteX(),
            x2: ends[1].getAbsoluteX() + ends[1].getGlyphWidth(),
            by: above ? staffTop - Math.min(...ys) : Math.max(...ys) - staffTop - STAFF,
          });
        }
        const groups = part.tuplets.map(tuplet => {
          tuplet.setContext(context).draw();
          const notes = tuplet.getNotes(),
            ends = [notes[0].getAbsoluteX(), notes[notes.length - 1].getAbsoluteX()],
            above = isOverStems(notes);
          const number = {
            hand: part.hand,
            above,
            system,
            x: (ends[0] + ends[1] + notes[0].getGlyphWidth()) / 2,
            edge: tuplet.getYPosition() + (above ? -9 : 9),
          };
          numbers.push(number);
          return { ...number, notes, bracketed: !notes.every(note => note.hasBeam()) };
        });
        part.events.forEach(({ event, index }, n) => {
          const note = part.notes[n];
          if (!(note instanceof StaveNote)) {
            // A hidden rest may still carry a sign, as a "dim." in the middle of the bar.
            columns.set(index, { x: (note.getAbsoluteX() + 6) * scale, system });
            return;
          }
          drawn.set(index, { note, system });
          const center = (note.getAbsoluteX() + note.getGlyphWidth() / 2) * scale;
          // The rest of a whole bar is centred, but what is written with it starts with the bar.
          const centred = !event.pitches.length && isWhole(bar, event.ticks);
          columns.set(index, { x: centred ? noteX * scale + 12 : center, system });
          if (!centred) layout.anchors.push({ tick: event.tick, x: center, system });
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
            const ys = [
              ...(note.hasStem() ? [topY, baseY] : []),
              ...note.getYs().flatMap(y => [y - 5, y + 5]),
            ].filter(Number.isFinite);
            // Two steps are one space of the staff.
            for (const { step } of event.graces ?? [])
              ys.push(note.getYs()[0] - (step - event.pitches[0].step) * 5 - GRACE_STEM);
            // Accents are outside the staff, and so is whatever is written next to them.
            const { above, below } = outerRoom(event);
            // A dot or a dash goes beside the head, or outside with two parts; two of them, one over the other.
            const beside = (event.marks ?? []).reduce((sum, mark) => sum + (besideHead[mark] ?? 0), 0),
              over = event.part ? goesAbove(event) : note.getStemDirection() === Stem.DOWN;
            // The number of a tuplet, for the note that is next to it.
            const beyond = groups
              .filter(g => g.notes.includes(note) && (g.bracketed || Math.abs(g.x - center / scale) < 12))
              .map(g => g.edge);
            layout.figures.set(index, {
              x: center,
              top:
                Math.min(
                  (above ? Math.min(...ys, staffTop) - above : Math.min(...ys)) - (over ? beside : 0),
                  ...beyond,
                ) * scale,
              bottom:
                Math.max(
                  (below ? Math.max(...ys, staffTop + STAFF) + below : Math.max(...ys)) + (over ? 0 : beside),
                  ...beyond,
                ) * scale,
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
  // Ends of bars come before the first note of the next one, which may be on another line.
  layout.anchors.sort((a, b) => a.tick - b.tick || a.system - b.system || b.x - a.x);
  if (printed) {
    drawMarks(context, exercise, layout, columns, numbers, reaches);
    drawOctaves(context, exercise, layout, columns, reaches);
    drawChords(context, exercise, layout, columns, reaches);
    drawEndings(context, exercise, layout, reaches);
    if (!rooms) {
      const needed = roomsFor(exercise, layout, reaches);
      if (needed.some(n => n.head > HEADROOM || n.gap > PRINTED_GAP || n.foot > FOOTROOM))
        return drawScore(host, exercise, width, needed);
    }
  }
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
