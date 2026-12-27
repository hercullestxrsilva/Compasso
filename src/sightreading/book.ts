import { z } from 'zod';
import type { Clef, Mark, Measure, PrintedExercise, ReadingEvent, ReadingHand } from './generator';
import { letterOf, letters, type Pitch } from './music';
import { excerptOf } from './page';

/**
 * A book of pieces to read, written as text so that a person can check it against the page. Each hand is a line
 * of figures, one group per bar:
 *
 *   {f} (c4h/1 d4~ | d4 e4 f#4>) r | [c4,e4]w :|
 *
 * Note: letter, sign as printed (# b n, ## bb), octave (c4 = middle C). Length: w h q e s t (t = 32nd) and up to two
 * dots; none = quarter; e3 = eighth of a triplet, and s5, s6 or s7 = five, six or seven sixteenths in the time of
 * four. r = rest, R = rest for the whole bar, x = silence that is not printed, [ ] = chord. Then, in this order:
 * marks (> accent, ^ marcato, ' staccato, v staccatissimo, _ tenuto, ! fermata, * trill, m mordent), ~ tie to
 * the next figure, /1 finger. In a chord, [c4~,e4] ties one note only. ( ) = slur. &c5 before a figure = small grace note.
 * {p} = dynamics.
 * Bars: | |: :| — with |1 and :|2 for the endings of the first and the second time — and 3/2 at the start of a bar changes the meter, key=f#,c# the key signature (key= cancels it).
 * @g and @f change the clef from there on; @8 starts an 8va line and @0 ends it, with the notes written as
 * printed, an octave below the sound. a // b = two parts on the same staff in this bar, the upper one first.
 * As on paper, a sign holds until the end of the bar and the key signature applies to the rest.
 *
 * Chord symbols are a line of their own, one group per bar and evenly spaced in it: "C7M | Dm7 G7 | C7M . . G7",
 * where a dot goes on with the chord before.
 */
export const BOOK_FORMAT = 'compasso-leitura';
/** The text of a book is wrong; the message says where. */
export class BookError extends Error {}

const short = z.string().trim().min(1).max(200);
const line = z.string().min(1).max(20000);
export const pieceSchema = z.looseObject({
  /** As in the book: "7", "2a", "Ex. 1d". Identifies the piece in the results. */
  number: z.string().trim().min(1).max(20),
  title: short,
  meter: z.string().regex(/^\d{1,2}\/(2|4|8|16)$/),
  /** Signs beside the clef, as printed; some books use only one that no major or minor key has. */
  signature: z
    .array(z.string().regex(/^[a-g][#b]$/))
    .max(7)
    .optional(),
  tempo: z
    .looseObject({
      text: z.string().max(60).optional(),
      /** The figure of the metronome mark; without `bpm`, the one to count when the book gives no number. */
      figure: z.enum(['e', 'q', 'q.', 'h', 'h.']),
      bpm: z.number().min(20).max(300).optional(),
    })
    .optional(),
  /** Clefs of the first bar when they are not the usual ones. */
  rightClef: z.enum(['treble', 'bass']).optional(),
  leftClef: z.enum(['treble', 'bass']).optional(),
  right: line,
  left: line,
  chords: line.optional(),
  /** Only these bars of the text, from the first to the last: a passage to practise by itself. */
  bars: z.tuple([z.number().int().min(1).max(5000), z.number().int().min(1).max(5000)]).optional(),
});
export type BookPiece = z.infer<typeof pieceSchema>;
/** Where the book is studied: technique goes to Aquecimento, the others to Leitura. */
const bookUse = z.literal('warmup').optional();
export const bookFileSchema = z.looseObject({
  format: z.literal(BOOK_FORMAT),
  version: z.literal(1),
  title: short,
  composer: z.string().max(200).optional(),
  use: bookUse,
  pieces: z.array(pieceSchema).min(1).max(500),
});
/** A book kept in the app. */
export const bookSchema = z.looseObject({
  id: z.string().min(1).max(100),
  title: short,
  composer: z.string().max(200).optional(),
  use: bookUse,
  pieces: z.array(pieceSchema).min(1).max(500),
  createdAt: z.string().max(50),
});
type LooseBook = z.infer<typeof bookSchema>;
export type Book = Pick<LooseBook, 'id' | 'title' | 'composer' | 'use' | 'pieces' | 'createdAt'>;

const lengths: Record<string, number> = { w: 16, h: 8, q: 4, e: 2, s: 1, t: 0.5 };
const lengthOf = (figure: string, dots: string) => lengths[figure] * (2 - 0.5 ** dots.length);
/** Figures the score can draw, in sixteenths. */
const drawable = new Set([0.5, 1, 1.5, 2, 3, 3.5, 4, 6, 7, 8, 12, 14, 16, 24]);
const signValue: Record<string, number> = { '#': 1, b: -1, n: 0, '##': 2, bb: -2 };
const marks: Record<string, Mark> = {
  '>': 'accent',
  '^': 'marcato',
  "'": 'staccato',
  v: 'staccatissimo',
  _: 'tenuto',
  '!': 'fermata',
};
/** The signs of a trill and of a mordent, written among the marks. */
const TRILL = '*',
  MORDENT = 'm';
/** Notes that share the time of a smaller number of the same figure. */
const inTheTimeOf: Record<string, number> = { 3: 2, 5: 4, 6: 4, 7: 4 };
/** Sums of thirds, fifths and sevenths without the crumbs of binary fractions, so both hands agree on every instant. */
const snap = (ticks: number) => Math.round(ticks * 420) / 420;

const notePattern = /^([a-g])(##|bb|[#bn]?)(\d)(~?)$/;
const figurePattern =
  /^(\(?)(?:\[([^\]]+)\]|([a-g](?:##|bb|[#bn]?)\d)|([rRx]))(?:([whqest])([3567]?))?(\.{0,2})([>^'v_!*m]*)(~?)(?:\/([1-5]))?(\)?)$/;
const gracePattern = /^&([a-g](?:##|bb|[#bn]?)\d(?:,[a-g](?:##|bb|[#bn]?)\d)*)$/;
const signPattern = '[a-g][#b]';
const keyPattern = new RegExp(`^key=((?:${signPattern}(?:,${signPattern})*)?)$`);

const signatureOf = (signs: string[]) =>
  signs.map((sign): Pitch => ({
    step: letters.indexOf(sign[0].toUpperCase() as (typeof letters)[number]),
    alter: signValue[sign[1]],
  }));

/** A note with its sign as printed and, at the end of a tie, where it comes from. */
interface Written {
  pitch: Pitch;
  printed: string;
  from?: Pitch;
}
interface BarEvent extends Omit<ReadingEvent, 'hand'> {
  notes: Written[];
  small: Written[];
  trilled: boolean;
  bitten: boolean;
}
interface Bar {
  meter: string;
  ticks: number;
  events: BarEvent[];
  repeatFrom: boolean;
  repeatTo: boolean;
  ending?: 1 | 2;
  signature?: Pitch[];
  clefs: { tick: number; clef: Clef }[];
}
const meterTicks = (meter: string) => {
  const [numerator, denominator] = meter.split('/').map(Number);
  return (numerator * 16) / denominator;
};

function readLine(text: string, piece: BookPiece, first: Pitch[], where: string): Bar[] {
  const fail = (what: string, at = bars.length + 1): never => {
    throw new BookError(`${where}, compasso ${at}: ${what}.`);
  };
  const bars: Bar[] = [];
  let meter = piece.meter,
    signature = first,
    dynamic: string | undefined,
    small: Written[] = [],
    /** Octaves of the 8va line now and at the start of the bar, where the second part takes it up. */
    octave = 0,
    barOctave = 0,
    /** Set while the bars belong to the first time. */
    firstTime: 1 | undefined;
  const newBar = (): Bar => ({ meter, ticks: 0, events: [], repeatFrom: false, repeatTo: false, clefs: [] });
  let bar = newBar();
  /** The one or two parts of the staff. What is held at the end of a bar goes on in the next one. */
  const parts = [0, 1].map(() => ({ ticks: 0, count: 0, held: [] as Pitch[], slurred: false, octave: 0 }));
  let part = parts[0],
    /** Notes held from the bar before: they may go on in either part. */
    pending: Pitch[] = [];

  const readNote = (name: string, fallback = false): Written & { tie: boolean } => {
    const note = notePattern.exec(name);
    if (!note) return fail(`não entendi a nota “${name}”`);
    const written = Number(note[3]) * 7 + letters.indexOf(note[1].toUpperCase() as (typeof letters)[number]);
    return {
      pitch: { step: written + 7 * octave, alter: 0 },
      printed: note[2],
      tie: !!note[4] || fallback,
    };
  };
  /** Connects the held notes to the ones that go on, and returns those that found none. */
  const connect = (held: Pitch[], events: BarEvent[]) =>
    held.filter(pitch => {
      const next = events.flatMap(e => e.notes).find(n => n.pitch.step === pitch.step && !n.from);
      if (next) next.from = pitch;
      return !next;
    });
  const close = () => {
    if (!bar.events.length) return;
    const split = parts[1].count > 0;
    if (split && parts[1].ticks !== parts[0].ticks) fail('as duas vozes não têm a mesma duração');
    if (parts.some(p => (p.ticks * 2) % 1)) fail('quiáltera incompleta');
    if (small.length) fail('o adorno não tem uma nota depois dele');
    if (split && parts[1].octave !== parts[0].octave) fail('as duas vozes não têm a mesma linha de oitava');
    if (
      connect(
        pending,
        bar.events.filter(e => !e.tick),
      ).length
    )
      fail('uma ligadura do compasso anterior não chega à mesma nota');
    // Signs hold until the end of the bar for the whole staff, so they are read in time order.
    const written = new Map<number, number>();
    for (const event of [...bar.events].sort((a, b) => a.tick - b.tick)) {
      // Under an 8va line a sign belongs to the place where it is printed.
      const place = (step: number) => step - 7 * (event.octave ?? 0);
      const inForce = (step: number) =>
        written.get(place(step)) ?? signature.find(s => letterOf(s.step) === letterOf(step))?.alter ?? 0;
      for (const { pitch, printed, from } of [...event.small, ...event.notes])
        if (printed) {
          pitch.alter = signValue[printed];
          pitch.sign = true;
          written.set(place(pitch.step), pitch.alter);
        } else
          // A tied note keeps its sign over the bar line without having it printed again.
          pitch.alter = from?.alter ?? inForce(pitch.step);
      const top = event.pitches[event.pitches.length - 1];
      if (event.trilled) event.trill = { step: top.step + 1, alter: inForce(top.step + 1) };
      if (event.bitten) event.mordent = { step: top.step - 1, alter: inForce(top.step - 1) };
    }
    for (const event of bar.events) {
      const held = event.notes.filter(n => n.from);
      if (held.length && held.length === event.notes.length) event.tied = true;
      else for (const { pitch } of held) pitch.held = true;
    }
    bar.ticks = parts[0].ticks;
    bars.push(bar);
    bar = newBar();
    pending = parts.flatMap(p => p.held);
    barOctave = octave;
    for (const p of parts) Object.assign(p, { ticks: 0, count: 0, held: [], octave });
    part = parts[0];
  };

  for (const token of text.trim().split(/\s+/)) {
    if (token === '|') {
      close();
      continue;
    }
    if (token === '|:') {
      close();
      bar.repeatFrom = true;
      continue;
    }
    if (token === '|1') {
      close();
      if (firstTime) fail('falta a casa da 2ª vez, “:|2”, antes de outra da 1ª');
      firstTime = bar.ending = 1;
      continue;
    }
    if (token === ':|' || token === ':|2') {
      if (!bar.events.length) fail('repetição sem notas antes dela');
      if (token === ':|2' && !firstTime) fail('“:|2” precisa da casa da 1ª vez, “|1”, antes dela');
      if (token === ':|' && firstTime) fail('a casa da 1ª vez, “|1”, termina com “:|2”');
      bar.repeatTo = true;
      close();
      if (firstTime) bar.ending = 2;
      firstTime = undefined;
      continue;
    }
    if (token === '//') {
      if (part === parts[1] || !part.count) fail('“//” separa duas vozes, a de cima primeiro');
      if (small.length) fail('o adorno não tem uma nota depois dele');
      for (const event of bar.events) event.part = 'upper';
      part = parts[1];
      octave = barOctave;
      continue;
    }
    if (/^\d+\/\d+$/.test(token)) {
      if (bar.events.length) fail('a fórmula de compasso só muda no começo do compasso');
      if (!/^\d{1,2}\/(2|4|8|16)$/.test(token)) fail(`“${token}” não é uma fórmula de compasso`);
      bar.meter = meter = token;
      continue;
    }
    const key = keyPattern.exec(token);
    if (key) {
      if (bar.events.length) fail('a armadura só muda no começo do compasso');
      bar.signature = signature = signatureOf(key[1] ? key[1].split(',') : []);
      continue;
    }
    if (token === '@g' || token === '@f') {
      bar.clefs.push({ tick: part.ticks, clef: token === '@g' ? 'treble' : 'bass' });
      continue;
    }
    if (token === '@8' || token === '@0') {
      octave = part.octave = token === '@8' ? 1 : 0;
      continue;
    }
    const grace = gracePattern.exec(token);
    if (grace) {
      small = grace[1].split(',').map(name => readNote(name));
      continue;
    }
    if (/^\{[^{}]{1,24}\}$/.test(token)) {
      dynamic = token.slice(1, -1).replaceAll('_', ' ');
      continue;
    }
    const match = figurePattern.exec(token);
    if (!match) return fail(`não entendi “${token}”`);
    const [, opens, chord, single, rest, figure, tuplet, dot, signs, tie, finger, closes] = match;
    const notes = rest
      ? []
      : (chord ? chord.split(',') : [single])
          .map(name => readNote(name, !!tie))
          .sort((a, b) => a.pitch.step - b.pitch.step);
    const trilled = signs.includes(TRILL),
      bitten = signs.includes(MORDENT),
      plain = [...signs].filter(sign => sign in marks);
    if (rest && (small.length || trilled || bitten)) fail(`“${token}” é uma pausa: adornos pedem uma nota`);
    const drawn = rest === 'R' ? meterTicks(meter) : lengthOf(figure || 'q', dot);
    // The rest of a whole bar looks the same in any meter.
    if (rest !== 'R' && !drawable.has(drawn)) fail(`“${token}” tem uma duração que o app não desenha`);
    const ticks = tuplet ? (drawn * inTheTimeOf[tuplet]) / Number(tuplet) : drawn;
    const event: BarEvent = {
      tick: part.ticks,
      ticks,
      pitches: notes.map(n => n.pitch),
      notes: notes.map(({ pitch, printed }) => ({ pitch, printed })),
      small,
      trilled,
      bitten,
      ...(octave && { octave }),
      ...(small.length && { graces: small.map(n => n.pitch) }),
      ...(part === parts[1] && { part: 'lower' as const }),
      ...(tuplet && { tuplet: { notes: Number(tuplet), time: inTheTimeOf[tuplet] } }),
      ...(rest === 'x' && { hidden: true }),
      ...(finger && { finger: Number(finger) }),
      ...(plain.length && { marks: plain.map(sign => marks[sign]) }),
      ...(dynamic && { dynamic }),
      ...((opens || closes) && { slur: opens && closes ? 'both' : opens ? 'start' : 'end' }),
    };
    if (connect(part.held, [event]).length) fail(`a ligadura antes de “${token}” não chega à mesma nota`);
    if (closes) {
      if (!part.slurred) fail(`“${token}” fecha uma ligadura que não foi aberta`);
      part.slurred = false;
    }
    if (opens) {
      if (part.slurred) fail(`“${token}” abre uma ligadura antes de fechar a anterior`);
      part.slurred = true;
    }
    bar.events.push(event);
    part.count++;
    part.ticks = snap(part.ticks + ticks);
    part.held = notes.filter(n => n.tie).map(n => n.pitch);
    dynamic = undefined;
    small = [];
  }
  close();
  if (firstTime) fail('a casa da 1ª vez, “|1”, termina com “:|2”', bars.length);
  if (pending.length) fail('a última nota tem uma ligadura sem continuação', bars.length);
  if (parts.some(p => p.slurred)) fail('uma ligadura ficou aberta', bars.length);
  return bars;
}

function chordsOf(text: string, measures: Measure[], name: string) {
  const bars = text.replace(/^\s*\||\|\s*$/g, '').split('|');
  if (bars.length !== measures.length)
    throw new BookError(`${name}: as cifras têm ${bars.length} compassos e a música, ${measures.length}.`);
  return bars.flatMap((bar, i) => {
    const { tick, ticks } = measures[i],
      symbols = bar.split(/\s+/).filter(Boolean);
    return symbols.flatMap((symbol, at) => {
      if (symbol === '.') return [];
      if (!/^[A-G][^|]{0,15}$/.test(symbol))
        throw new BookError(`${name}, compasso ${i + 1}: não entendi a cifra “${symbol}”.`);
      return [{ tick: tick + (at * ticks) / symbols.length, symbol }];
    });
  });
}

/** The piece as an exercise, or an error that says where the text is wrong. */
export function exerciseOf(piece: BookPiece): PrintedExercise {
  const whole = wholeOf(piece);
  if (!piece.bars) return whole;
  const [from, to] = piece.bars;
  const passage = excerptOf(whole, from, to);
  if (!passage) throw new BookError(`${piece.title}: a peça não tem os compassos ${from} a ${to}.`);
  return passage;
}
function wholeOf(piece: BookPiece): PrintedExercise {
  const signature = signatureOf(piece.signature ?? []);
  const name = `Peça ${piece.number}`;
  const lines = {
    right: readLine(piece.right, piece, signature, `${name}, mão direita`),
    left: readLine(piece.left, piece, signature, `${name}, mão esquerda`),
  };
  const { right, left } = lines;
  if (right.length !== left.length)
    throw new BookError(`${name}: a mão direita tem ${right.length} compassos e a esquerda, ${left.length}.`);
  const beat = piece.tempo ? lengthOf(piece.tempo.figure[0], piece.tempo.figure.slice(1)) : undefined;
  const pulse = beat ?? 16 / Number(piece.meter.split('/')[1]);

  const measures: Measure[] = [];
  const clefChanges: PrintedExercise['printed']['clefChanges'] = [];
  const events: Record<ReadingHand, ReadingEvent[]> = { right: [], left: [] };
  /** A repeat sign inside the bar: ":| |:" between two parts that together have its length. */
  const isDivided = (i: number) => {
    const bar = right[i],
      next = right[i + 1];
    return (
      !!next &&
      (bar.repeatTo || left[i].repeatTo) &&
      (next.repeatFrom || left[i + 1].repeatFrom) &&
      bar.meter === next.meter &&
      bar.ticks + next.ticks === meterTicks(bar.meter)
    );
  };
  let tick = 0;
  right.forEach((bar, i) => {
    const other = left[i],
      full = meterTicks(bar.meter);
    const fail = (what: string) => {
      throw new BookError(`${name}, compasso ${i + 1}: ${what}.`);
    };
    if (bar.meter !== other.meter) fail('as mãos têm fórmulas de compasso diferentes');
    if (JSON.stringify(bar.signature) !== JSON.stringify(other.signature))
      fail('as mãos têm armaduras diferentes');
    if (bar.ending !== other.ending) fail('as mãos têm casas de repetição diferentes');
    if (bar.ticks !== other.ticks) fail('as mãos não têm a mesma duração');
    const first = i === 0,
      last = i === right.length - 1;
    // Only the pickup and the last bar may be incomplete; a closing note may hold for longer.
    const divided = isDivided(i),
      into = i && isDivided(i - 1) ? right[i - 1].ticks : 0;
    if (bar.ticks < full && !first && !last && !divided && !into) fail('faltam tempos');
    if (bar.ticks > full && !(last && bar.ticks % full === 0)) fail('sobram tempos');
    const ticks = divided || into ? bar.ticks : Math.max(full, bar.ticks),
      pickup = first && !divided && bar.ticks < full ? full - bar.ticks : 0;
    if (Math.max(full, ticks) % pulse) fail('a figura do andamento não divide o compasso');
    measures.push({
      tick,
      ticks,
      meter: bar.meter,
      ...((bar.repeatFrom || other.repeatFrom) && { repeatFrom: true }),
      ...((bar.repeatTo || other.repeatTo) && { repeatTo: true }),
      ...(into && { into }),
      ...(bar.ending && { ending: bar.ending }),
      ...(bar.signature && { signature: bar.signature }),
    });
    for (const hand of ['right', 'left'] as const) {
      const from = tick + pickup;
      for (const { notes: _notes, small: _small, trilled: _trilled, bitten: _bitten, ...event } of lines[
        hand
      ][i].events)
        events[hand].push({ ...event, hand, tick: from + event.tick });
      for (const change of lines[hand][i].clefs)
        clefChanges.push({ hand, tick: change.tick ? from + change.tick : tick, clef: change.clef });
    }
    tick += ticks;
  });
  return {
    meter: piece.meter,
    bars: measures.filter(m => !m.into).length,
    hands: ['right', 'left'],
    events: [...events.right, ...events.left],
    printed: {
      title: piece.title,
      number: piece.number,
      signature,
      clefs: { right: piece.rightClef ?? 'treble', left: piece.leftClef ?? 'bass' },
      clefChanges,
      measures,
      beat: pulse,
      ...(piece.tempo && { tempo: { text: piece.tempo.text, bpm: piece.tempo.bpm } }),
      ...(piece.chords && { chords: chordsOf(piece.chords, measures, name) }),
    },
  };
}

/** Reads the file of a book. Every piece is checked now, so none fails later in the middle of a study. */
export function parseBook(text: string): Pick<Book, 'title' | 'composer' | 'use' | 'pieces'> {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new BookError('Este arquivo não é um livro de leitura do Compasso.');
  }
  if ((value as { format?: unknown } | null)?.format !== BOOK_FORMAT)
    throw new BookError('Este arquivo não é um livro de leitura do Compasso.');
  const parsed = bookFileSchema.safeParse(value);
  if (!parsed.success) {
    const [first, index] = parsed.error.issues[0].path;
    const piece = first === 'pieces' && typeof index === 'number' ? ` na ${index + 1}ª peça` : '';
    throw new BookError(`O livro tem um campo fora do formato esperado${piece}.`);
  }
  const { title, composer, use, pieces } = parsed.data;
  const numbers = new Set<string>();
  for (const piece of pieces) {
    if (numbers.has(piece.number))
      throw new BookError(`O livro tem duas peças com o número ${piece.number}.`);
    numbers.add(piece.number);
    exerciseOf(piece);
  }
  return { title, composer, ...(use && { use }), pieces };
}
