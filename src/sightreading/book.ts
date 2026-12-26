import { z } from 'zod';
import type { Measure, PrintedExercise, ReadingEvent, ReadingHand } from './generator';
import { letterOf, letters, type Pitch } from './music';

/**
 * A book of pieces to read, written as text so that a person can check it against the page. Each hand is a line
 * of figures, one group per bar:
 *
 *   {f} (c4h/1 d4~ | d4 e4 f#4>) r | [c4,e4]w :|
 *
 * Note: letter, sign as printed (# b n), octave (c4 = middle C). Length: w h q e s and dots; none = quarter.
 * r = rest, R = rest for the whole bar, [ ] = chord. Then, in this order: > accent, ~ tie to the next figure,
 * /1 finger. ( ) = slur. {p} = dynamics. Bars: | |: :| — and 3/2 at the start of a bar changes the meter.
 * As on paper, a sign holds until the end of the bar and the key signature applies to the rest.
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
      /** The figure of the metronome mark. */
      figure: z.enum(['e', 'q', 'q.', 'h', 'h.']),
      bpm: z.number().min(20).max(300),
    })
    .optional(),
  /** Clef of the lower staff when it is not the bass one. */
  leftClef: z.enum(['treble', 'bass']).optional(),
  right: line,
  left: line,
});
export type BookPiece = z.infer<typeof pieceSchema>;
export const bookFileSchema = z.looseObject({
  format: z.literal(BOOK_FORMAT),
  version: z.literal(1),
  title: short,
  composer: z.string().max(200).optional(),
  pieces: z.array(pieceSchema).min(1).max(500),
});
/** A book kept in the app. */
export const bookSchema = z.looseObject({
  id: z.string().min(1).max(100),
  title: short,
  composer: z.string().max(200).optional(),
  pieces: z.array(pieceSchema).min(1).max(500),
  createdAt: z.string().max(50),
});
type LooseBook = z.infer<typeof bookSchema>;
export type Book = Pick<LooseBook, 'id' | 'title' | 'composer' | 'pieces' | 'createdAt'>;

const lengths: Record<string, number> = { w: 16, h: 8, q: 4, e: 2, s: 1 };
const lengthOf = (figure: string, dots: string) => lengths[figure] * (2 - 0.5 ** dots.length);
/** Figures the score can draw, in sixteenths. */
const drawable = new Set([1, 2, 3, 4, 6, 8, 12, 16, 24]);
const signValue: Record<string, number> = { '#': 1, b: -1, n: 0 };

const notePattern = /^([a-g])([#bn]?)(\d)$/;
const figurePattern =
  /^(\(?)(?:\[([^\]]+)\]|([a-g][#bn]?\d)|(r|R))([whqes]?)(\.{0,1})(>?)(~?)(?:\/([1-5]))?(\)?)$/;

interface Bar {
  meter: string;
  ticks: number;
  events: Omit<ReadingEvent, 'hand' | 'tick'>[];
  repeatFrom: boolean;
  repeatTo: boolean;
}
const meterTicks = (meter: string) => {
  const [numerator, denominator] = meter.split('/').map(Number);
  return (numerator * 16) / denominator;
};

function readLine(text: string, piece: BookPiece, signature: Pitch[], where: string): Bar[] {
  const fail = (bar: number, what: string): never => {
    throw new BookError(`${where}, compasso ${bar}: ${what}.`);
  };
  const bars: Bar[] = [];
  let meter = piece.meter,
    held: Pitch[] | null = null,
    slurred = false,
    dynamic: string | undefined;
  let bar: Bar = { meter, ticks: 0, events: [], repeatFrom: false, repeatTo: false };
  /** Signs already written in this bar, by step. */
  let written = new Map<number, number>();
  const close = () => {
    if (!bar.events.length) return;
    bars.push(bar);
    bar = { meter, ticks: 0, events: [], repeatFrom: false, repeatTo: false };
    written = new Map();
  };
  for (const token of text.trim().split(/\s+/)) {
    const at = bars.length + 1;
    if (token === '|') {
      close();
      continue;
    }
    if (token === '|:') {
      close();
      bar.repeatFrom = true;
      continue;
    }
    if (token === ':|') {
      if (!bar.events.length) fail(at, 'repetição sem notas antes dela');
      bar.repeatTo = true;
      close();
      continue;
    }
    if (/^\d+\/\d+$/.test(token)) {
      if (bar.events.length) fail(at, 'a fórmula de compasso só muda no começo do compasso');
      if (!/^\d{1,2}\/(2|4|8|16)$/.test(token)) fail(at, `“${token}” não é uma fórmula de compasso`);
      bar.meter = meter = token;
      continue;
    }
    if (/^\{[^{}]{1,12}\}$/.test(token)) {
      dynamic = token.slice(1, -1);
      continue;
    }
    const match = figurePattern.exec(token);
    if (!match) return fail(at, `não entendi “${token}”`);
    const [, opens, chord, single, rest, figure, dot, accent, tie, finger, closes] = match;
    const pitches = rest
      ? []
      : (chord ? chord.split(',') : [single])
          .map((name): Pitch => {
            const note = notePattern.exec(name);
            if (!note) return fail(at, `não entendi a nota “${name}”`);
            const step =
              Number(note[3]) * 7 + letters.indexOf(note[1].toUpperCase() as (typeof letters)[number]);
            if (note[2]) {
              written.set(step, signValue[note[2]]);
              return { step, alter: signValue[note[2]], sign: true };
            }
            const before = held?.find(p => p.step === step);
            // A tied note keeps its sign over the bar line without having it printed again.
            const alter: number = before
              ? before.alter
              : (written.get(step) ?? signature.find(s => letterOf(s.step) === letterOf(step))?.alter ?? 0);
            return { step, alter };
          })
          .sort((a, b) => a.step - b.step);
    const ticks = rest === 'R' ? meterTicks(meter) : lengthOf(figure || 'q', dot);
    if (!drawable.has(ticks)) fail(at, `“${token}” tem uma duração que o app não desenha`);
    if (held && (pitches.length !== held.length || pitches.some((p, i) => p.step !== held![i].step)))
      fail(at, `a ligadura antes de “${token}” não chega à mesma nota`);
    if (closes) {
      if (!slurred) fail(at, `“${token}” fecha uma ligadura que não foi aberta`);
      slurred = false;
    }
    if (opens) {
      if (slurred) fail(at, `“${token}” abre uma ligadura antes de fechar a anterior`);
      slurred = true;
    }
    bar.events.push({
      ticks,
      pitches,
      ...(held && { tied: true }),
      ...(finger && { finger: Number(finger) }),
      ...(accent && { accent: true }),
      ...(dynamic && { dynamic }),
      ...((opens || closes) && { slur: opens && closes ? 'both' : opens ? 'start' : 'end' }),
    });
    bar.ticks += ticks;
    dynamic = undefined;
    held = tie ? pitches : null;
  }
  close();
  if (held) fail(bars.length, 'a última nota tem uma ligadura sem continuação');
  if (slurred) fail(bars.length, 'uma ligadura ficou aberta');
  return bars;
}

/** The piece as an exercise, or an error that says where the text is wrong. */
export function exerciseOf(piece: BookPiece): PrintedExercise {
  const signature = (piece.signature ?? []).map((sign): Pitch => ({
    step: letters.indexOf(sign[0].toUpperCase() as (typeof letters)[number]),
    alter: signValue[sign[1]],
  }));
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
  const events: Record<ReadingHand, ReadingEvent[]> = { right: [], left: [] };
  let tick = 0;
  right.forEach((bar, i) => {
    const other = left[i],
      full = meterTicks(bar.meter);
    const fail = (what: string) => {
      throw new BookError(`${name}, compasso ${i + 1}: ${what}.`);
    };
    if (bar.meter !== other.meter) fail('as mãos têm fórmulas de compasso diferentes');
    if (bar.ticks !== other.ticks) fail('as mãos não têm a mesma duração');
    const first = i === 0,
      last = i === right.length - 1;
    // Only the pickup and the last bar may be incomplete; a closing note may hold for longer.
    if (bar.ticks < full && !first && !last) fail('faltam tempos');
    if (bar.ticks > full && !(last && bar.ticks % full === 0)) fail('sobram tempos');
    const ticks = Math.max(full, bar.ticks),
      pickup = first && bar.ticks < full ? full - bar.ticks : 0;
    if (ticks % pulse) fail('a figura do andamento não divide o compasso');
    measures.push({
      tick,
      ticks,
      meter: bar.meter,
      ...((bar.repeatFrom || other.repeatFrom) && { repeatFrom: true }),
      ...((bar.repeatTo || other.repeatTo) && { repeatTo: true }),
    });
    for (const hand of ['right', 'left'] as const) {
      let from = tick + pickup;
      for (const event of lines[hand][i].events) {
        events[hand].push({ ...event, hand, tick: from });
        from += event.ticks;
      }
    }
    tick += ticks;
  });
  return {
    meter: piece.meter,
    bars: measures.length,
    hands: ['right', 'left'],
    events: [...events.right, ...events.left],
    printed: {
      title: piece.title,
      number: piece.number,
      signature,
      clefs: { right: 'treble', left: piece.leftClef ?? 'bass' },
      measures,
      beat: pulse,
      ...(piece.tempo && { tempo: { text: piece.tempo.text, bpm: piece.tempo.bpm } }),
    },
  };
}

/** Reads the file of a book. Every piece is checked now, so none fails later in the middle of a study. */
export function parseBook(text: string): Pick<Book, 'title' | 'composer' | 'pieces'> {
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
  const { title, composer, pieces } = parsed.data;
  const numbers = new Set<string>();
  for (const piece of pieces) {
    if (numbers.has(piece.number))
      throw new BookError(`O livro tem duas peças com o número ${piece.number}.`);
    numbers.add(piece.number);
    exerciseOf(piece);
  }
  return { title, composer, pieces };
}
