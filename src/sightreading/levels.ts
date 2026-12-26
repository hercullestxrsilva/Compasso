/** Durations are counted in sixteenths: 4 = quarter note. */
export type Meter = '2/4' | '3/4' | '4/4' | '6/8';
export const meters: Record<Meter, { bar: number; beat: number; numerator: number; denominator: 4 | 8 }> = {
  '2/4': { bar: 8, beat: 4, numerator: 2, denominator: 4 },
  '3/4': { bar: 12, beat: 4, numerator: 3, denominator: 4 },
  '4/4': { bar: 16, beat: 4, numerator: 4, denominator: 4 },
  '6/8': { bar: 12, beat: 6, numerator: 6, denominator: 8 },
};

/** Rhythm figures; a negative value is a rest. */
export const cells = {
  quarter: [4],
  half: [8],
  dottedHalf: [12],
  whole: [16],
  eighths: [2, 2],
  dotted: [6, 2],
  rest: [-4],
  dottedEighth: [3, 1],
  gallop: [2, 1, 1],
  sixteenths: [1, 1, 1, 1],
  syncopation: [2, 4, 2],
} as const;
export const compoundCells = {
  beat: [6],
  bar: [12],
  trochee: [4, 2],
  eighths: [2, 2, 2],
  dotted: [3, 1, 2],
  sixteenths: [2, 1, 1, 2],
} as const;
export type Weights<T> = Partial<Record<keyof T, number>>;

/** What the left hand does while the right one sings. */
export type Accompaniment = 'long' | 'steps' | 'intervals' | 'broken' | 'triads';

export interface Level {
  level: number;
  title: string;
  summary: string;
  hands: 'one' | 'alternate' | 'both';
  keys: string[];
  meters: Meter[];
  bars: number;
  rhythm: Weights<typeof cells>;
  compound?: Weights<typeof compoundCells>;
  /** Largest melodic interval, in steps: 1 = a second, 7 = an octave. */
  maxLeap: number;
  /** How many neighbouring white keys the melody may use; 5 = five-finger position. */
  span: number;
  accompaniment: Accompaniment[];
  /** Chance of a chromatic approach where one fits. */
  chromatic: number;
  /** Chance of a second note under a melody note on the beat. */
  doubles: number;
  ties: boolean;
  bpm: number;
}

const easy = ['C', 'G', 'F', 'Am', 'Dm'];
const medium = [...easy, 'D', 'Em', 'Gm'];
const wide = [...medium, 'Bb', 'A', 'Bm'];
const wider = [...wide, 'Eb', 'Cm', 'F#m'];
const most = [...wider, 'E', 'Ab', 'Fm', 'C#m'];
export const allKeys = [...most, 'B', 'Db'];
const slowCompound = { beat: 3, bar: 1, trochee: 3, eighths: 3 };
const fullCompound = { beat: 2, trochee: 3, eighths: 3, dotted: 2, sixteenths: 2 };

/** The app's own progression, from one hand in one position to both hands across the keyboard. */
export const levels: Level[] = [
  {
    level: 1,
    title: 'Primeiros passos',
    summary: 'Uma mão em cinco dedos, só graus vizinhos, em Dó maior.',
    hands: 'one',
    keys: ['C'],
    meters: ['4/4'],
    bars: 4,
    rhythm: { quarter: 5, half: 3 },
    maxLeap: 1,
    span: 5,
    accompaniment: ['long'],
    chromatic: 0,
    doubles: 0,
    ties: false,
    bpm: 60,
  },
  {
    level: 2,
    title: 'Pequenos saltos',
    summary: 'Uma mão em cinco dedos, com terças. Dó, Sol e Fá maior.',
    hands: 'one',
    keys: ['C', 'G', 'F'],
    meters: ['4/4', '3/4'],
    bars: 4,
    rhythm: { quarter: 5, half: 3, dottedHalf: 1 },
    maxLeap: 2,
    span: 5,
    accompaniment: ['long'],
    chromatic: 0,
    doubles: 0,
    ties: false,
    bpm: 60,
  },
  {
    level: 3,
    title: 'Uma mão de cada vez',
    summary: 'As duas claves, com as mãos alternadas. Entram colcheias e tons menores.',
    hands: 'alternate',
    keys: easy,
    meters: ['4/4', '3/4', '2/4'],
    bars: 4,
    rhythm: { quarter: 5, half: 2, eighths: 3 },
    maxLeap: 2,
    span: 5,
    accompaniment: ['long'],
    chromatic: 0,
    doubles: 0,
    ties: false,
    bpm: 60,
  },
  {
    level: 4,
    title: 'Mãos juntas',
    summary: 'Melodia na direita, notas longas na esquerda, em cinco dedos.',
    hands: 'both',
    keys: easy,
    meters: ['4/4', '3/4', '2/4'],
    bars: 4,
    rhythm: { quarter: 5, half: 2, eighths: 2 },
    maxLeap: 2,
    span: 5,
    accompaniment: ['long'],
    chromatic: 0,
    doubles: 0,
    ties: false,
    bpm: 56,
  },
  {
    level: 5,
    title: 'Duas vozes',
    summary: 'Esquerda mais ativa, saltos até a quinta e semínima pontuada.',
    hands: 'both',
    keys: medium,
    meters: ['4/4', '3/4', '2/4'],
    bars: 8,
    rhythm: { quarter: 4, half: 1, eighths: 4, dotted: 3 },
    maxLeap: 4,
    span: 5,
    accompaniment: ['long', 'steps'],
    chromatic: 0,
    doubles: 0,
    ties: false,
    bpm: 60,
  },
  {
    level: 6,
    title: 'Fora da posição',
    summary: 'Melodia em uma oitava, pausas, intervalos na esquerda e alguns acidentes.',
    hands: 'both',
    keys: wide,
    meters: ['4/4', '3/4', '2/4'],
    bars: 8,
    rhythm: { quarter: 4, half: 1, eighths: 4, dotted: 2, rest: 1 },
    maxLeap: 4,
    span: 8,
    accompaniment: ['steps', 'intervals'],
    chromatic: 0.15,
    doubles: 0,
    ties: false,
    bpm: 63,
  },
  {
    level: 7,
    title: 'Compasso composto',
    summary: 'Entra o 6/8, o baixo quebrado, saltos de sexta e colcheia pontuada.',
    hands: 'both',
    keys: wider,
    meters: ['6/8', '4/4', '3/4'],
    bars: 8,
    rhythm: { quarter: 3, half: 1, eighths: 4, dotted: 2, rest: 1, dottedEighth: 2 },
    compound: slowCompound,
    maxLeap: 5,
    span: 8,
    accompaniment: ['steps', 'intervals', 'broken'],
    chromatic: 0.2,
    doubles: 0.1,
    ties: false,
    bpm: 63,
  },
  {
    level: 8,
    title: 'Síncopes e ligaduras',
    summary: 'Semicolcheias, síncopes, ligaduras e acordes na esquerda.',
    hands: 'both',
    keys: most,
    meters: ['4/4', '3/4', '2/4', '6/8'],
    bars: 8,
    rhythm: { quarter: 3, eighths: 4, dotted: 2, rest: 1, dottedEighth: 1, gallop: 2, syncopation: 2 },
    compound: fullCompound,
    maxLeap: 5,
    span: 9,
    accompaniment: ['intervals', 'broken', 'triads'],
    chromatic: 0.25,
    doubles: 0.15,
    ties: true,
    bpm: 66,
  },
  {
    level: 9,
    title: 'Leitura fluente',
    summary: 'Saltos até a oitava, notas duplas na direita e quase todos os tons.',
    hands: 'both',
    keys: most,
    meters: ['4/4', '3/4', '2/4', '6/8'],
    bars: 8,
    rhythm: {
      quarter: 2,
      eighths: 4,
      dotted: 2,
      rest: 1,
      dottedEighth: 2,
      gallop: 2,
      sixteenths: 2,
      syncopation: 2,
    },
    compound: fullCompound,
    maxLeap: 7,
    span: 10,
    accompaniment: ['steps', 'broken', 'triads'],
    chromatic: 0.3,
    doubles: 0.3,
    ties: true,
    bpm: 72,
  },
  {
    level: 10,
    title: 'Tudo junto',
    summary: 'Doze compassos, todos os recursos e todos os tons do app.',
    hands: 'both',
    keys: allKeys,
    meters: ['4/4', '3/4', '2/4', '6/8'],
    bars: 12,
    rhythm: {
      quarter: 2,
      eighths: 3,
      dotted: 2,
      rest: 1,
      dottedEighth: 2,
      gallop: 3,
      sixteenths: 3,
      syncopation: 3,
    },
    compound: fullCompound,
    maxLeap: 7,
    span: 12,
    accompaniment: ['steps', 'broken', 'triads'],
    chromatic: 0.35,
    doubles: 0.4,
    ties: true,
    bpm: 80,
  },
];
export const MAX_LEVEL = levels.length;
export const levelSpec = (level: number) => levels[Math.min(MAX_LEVEL, Math.max(1, Math.round(level))) - 1];
