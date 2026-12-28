import { midiOf, type Pitch } from '../sightreading/music';
import {
  above,
  closed,
  degreeRoot,
  dominantOf,
  harmonyKeys,
  minorTetrad,
  near,
  notesOver,
  passingOn,
  scaleNote,
  seventhOn,
  substituteTo,
  tetrad,
  toneOf,
  triad,
  chordTones,
  type Chord,
  type Degree,
  type Tone,
} from './chords';
import type { Bar, Figure, Score } from './score';
import { BASS, bass, guides, lead, LEFT, RIGHT, rootless, upper, type Window } from './voicings';

/**
 * The pages of Harmonia, written by the app in the chosen key: each one is a recipe over the degrees of the key,
 * so the same idea can be studied in all twelve.
 */
export const REST: Pitch[] = [];
export const whole = (notes: Pitch[]): Bar => [[notes, 'w']];
export const halves = (first: Pitch[], second = first): Bar => [
  [first, 'h'],
  [second, 'h'],
];
export const quarters = (...notes: Pitch[][]): Bar => notes.map(n => [n, 'q']);
export const eighths = (notes: Pitch[]): Bar => notes.map(n => [[n], 'e']);
/** Beat 1 and the "and" of beat 2: the most used rhythm of jazz accompaniment. */
export const charleston = (notes: Pitch[]): Bar => [
  [notes, 'q.'],
  [notes, 'e'],
  [REST, 'h'],
];
export const singles = (chords: Chord[]) => chords.map(chord => [chord]);
export const last = <T>(list: readonly T[], i: number) => i === list.length - 1;

/** A step of the scale, counted from the tonic in the hand: 8 is its octave, 0 the note below it. */
const degreeAt = (path: number) => (((((path - 1) % 7) + 7) % 7) + 1) as Degree;
/** Up and down the harmonic field, two chords a bar and a long one at the end. */
const climb = [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1];
/** The same walk with V, VI and VII under the tonic: with more notes, the hands stay in the middle. */
const nearby = [1, 2, 3, 4, -2, -1, 0, 1, 0, -1, -2, 4, 3, 2, 1];
function inPairs<T>(items: T[], write: (item: T) => Pitch[]): Bar[] {
  const bars: Bar[] = [];
  for (let i = 0; i + 1 < items.length; i += 2) bars.push(halves(write(items[i]), write(items[i + 1])));
  if (items.length % 2) bars.push(whole(write(items[items.length - 1])));
  return bars;
}
const pairsOf = (chords: Chord[]) =>
  Array.from({ length: Math.ceil(chords.length / 2) }, (_, i) => chords.slice(2 * i, 2 * i + 2));

/** The seventh chords of the field, shared between the hands. */
function split(key: string, left: (c: Chord) => Tone[], right: (c: Chord) => Tone[]): Score {
  const tonic = near(degreeRoot(key, 1), BASS);
  const steps = nearby.map(path => ({
    root: scaleNote(key, tonic, path),
    chord: tetrad(key, degreeAt(path)),
  }));
  return {
    left: inPairs(steps, ({ root, chord }) => notesOver(root, left(chord))),
    right: inPairs(steps, ({ root, chord }) => notesOver(above(root, [7, 12]), right(chord))),
    chords: pairsOf(steps.map(s => s.chord)),
  };
}

export const third = (chord: Chord) => toneOf(chord, 'third');
export const fifth = (chord: Chord) => toneOf(chord, 'fifth');
export const seventh = (chord: Chord) => toneOf(chord, 'seventh');
/** The third an octave higher. */
const tenth = (chord: Chord): Tone => (third(chord) === '3' ? '10' : 'b10');
export const all = (chord: Chord) => chordTones(chord);
export const triads = (key: string, ...list: Degree[]) => list.map(degree => triad(key, degree));
export const sevenths = (key: string, ...list: Degree[]) => list.map(degree => tetrad(key, degree));

/** Bass notes one after the other, each as close as it can be to the one before. */
export function bassLine(chords: Chord[], [low, high]: Window = [38, 52]) {
  const line: Pitch[] = [];
  for (const chord of chords) {
    const before = line[line.length - 1];
    const close = before ? near(chord.root, midiOf(before)) : bass(chord);
    const midi = midiOf(close);
    line.push(midi < low ? above(close, [7, 12]) : midi > high ? { ...close, step: close.step - 7 } : close);
  }
  return line;
}

/** II–V–I with the tonic for two bars, played twice: the second time from another position of the hand. */
export function twoFiveOne(
  chords: Chord[],
  tonesOf: (chord: Chord) => Tone[],
  starts: [number, number],
  window = RIGHT,
): Score {
  const round = [chords[0], chords[1], chords[2], chords[2]];
  const right = starts.flatMap(start => lead(round, tonesOf, window, start));
  const line = bassLine(round);
  return {
    right: right.map(whole),
    left: [...line, ...line].map(note => whole([note])),
    chords: [...round, ...round].map((chord, i) => [i % 4 === 3 ? null : chord]),
  };
}
const inKey = (key: string) => sevenths(key, 2, 5, 1);
/** The key that is some semitones away, with the name that it has in the section. */
const keyFrom = (key: string, semitones: number) => {
  const wanted = (midiOf(degreeRoot(key, 1)) + semitones + 120) % 12;
  return harmonyKeys.find(k => midiOf(degreeRoot(k, 1)) % 12 === wanted)!;
};

/** Melodies stay from middle C up, over a left hand that stays under it. */
const melodyTonic = (key: string) => near(degreeRoot(key, 1), 65.5);
type Step = readonly [degree: number | null, length: string];
/** A tune by the degrees of the scale: "3 3 4 5q | 5h 3" (r = rest; no letter = quarter). */
function tune(key: string, text: string): Bar[] {
  const tonic = melodyTonic(key);
  return text.split('|').map(bar =>
    bar
      .trim()
      .split(/\s+/)
      .map((note): Step => {
        const [, degree, length] = /^(r|\d)(.*)$/.exec(note)!;
        return [degree === 'r' ? null : Number(degree), length || 'q'];
      })
      .map(([degree, length]): Figure => [degree === null ? REST : [scaleNote(key, tonic, degree)], length]),
  );
}
/** "Ode à Alegria", from the ninth symphony of Beethoven (1824). */
const ODE = '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3q. 2e 2h | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2q. 1e 1h';
/** "Ah! vous dirai-je, maman", a French tune of the 18th century: "Brilha, brilha, estrelinha". */
const STAR_A = '1 1 5 5 | 6 6 5h | 4 4 3 3 | 2 2 1h',
  STAR = `${STAR_A} | 5 5 4 4 | 3 3 2h | 5 5 4 4 | 3 3 2h | ${STAR_A}`;
/** "When the Saints Go Marching In", a traditional spiritual, in its simplest form. */
const SAINTS =
  'r 1 3 4 | 5w | r 1 3 4 | 5w | r 1 3 4 | 5h 3h | 1h 3h | 2w | r 3 3 2 | 1h. 1 | 3h 5 5 | 4w | rh 3 4 | 5h 3h | 1h 2h | 1w';

/** Block chords under a melody: one or two a bar. */
function blocks(chords: Chord[][], tonesOf: (chord: Chord) => readonly Tone[]): Bar[] {
  const list = lead(chords.flat(), tonesOf, LEFT);
  let at = 0;
  return chords.map(bar => (bar.length === 1 ? whole(list[at++]) : halves(list[at++], list[at++])));
}
/** Three notes for the left hand: a seventh chord goes without its fifth. */
const three = (chord: Chord): Tone[] =>
  all(chord).length > 3 ? ['1', third(chord), seventh(chord)] : [...all(chord)];

const LOW_BASS = 41;
/** Under the melody, over the bass. */
const OFFBEAT: Window = [46, 59];
/** Bass, chord, fifth, chord. */
function stride(chords: Chord[]): Bar[] {
  const hands = lead(chords, three, OFFBEAT);
  return chords.map((chord, i) => {
    const root = bass(chord, LOW_BASS);
    // The last one rests on its root, too.
    if (last(chords, i))
      return [
        [[root], 'q'],
        [hands[i], 'h.'],
      ];
    // The fifth goes under the root when it fits on the piano's comfortable side.
    const over = notesOver(root, [fifth(chord)])[0];
    const under = midiOf(over) >= 46 ? { ...over, step: over.step - 7 } : over;
    return quarters([root], hands[i], [under], hands[i]);
  });
}

const loop: Degree[] = [1, 6, 4, 5, 1, 4, 5, 1];
/** A line of long notes over the accompaniments: the top of each chord and the note under it. */
function long(chords: Chord[], length: 'h' | 'h.' = 'h'): Bar[] {
  const hands = lead(chords, all, [64, 81], 1);
  return hands.map((hand, i): Bar => {
    const top = [hand[hand.length - 1]];
    if (length === 'h.') return [[top, 'h.']];
    return last(hands, i) ? whole(top) : halves(top, [hand[hand.length - 2]]);
  });
}
/** A figure of the left hand, note by note, over each chord of the loop. */
function pattern(key: string, tones: (chord: Chord) => Tone[], around: number): Score {
  const chords = triads(key, ...loop);
  return {
    right: long(chords),
    left: chords.map((chord, i) => {
      const root = near(chord.root, around);
      return last(chords, i) ? whole([root]) : eighths(notesOver(root, tones(chord)));
    }),
    chords: singles(chords),
  };
}
const alberti = (chord: Chord): Tone[] => ['1', fifth(chord), third(chord), fifth(chord)];

/** The twelve bars of the blues, by their degrees. */
export const bluesDegrees: Degree[] = [1, 4, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5];
export const blues = (key: string) => bluesDegrees.map(degree => seventhOn(key, degree));
/** The same twelve bars, with the chords that jazz added to them. */
export function jazzBlues(key: string): Chord[][] {
  const [one, four, six] = ([1, 4, 6] as Degree[]).map(degree => seventhOn(key, degree)),
    [two, five] = sevenths(key, 2, 5);
  return [
    [one],
    [four],
    [one],
    [one],
    [four],
    [passingOn(four)],
    [one],
    [six],
    [two],
    [five],
    [one, six],
    [two, five],
  ];
}
/** Root and fifth, half notes: the bass that walks in two. */
const inTwo = (chord: Chord, root: Pitch) => halves([root], notesOver(root, [fifth(chord)]));
/** Tonic, minor third, fourth, raised fourth, fifth and minor seventh. */
const bluesScale = [
  [0, 0],
  [2, 3],
  [3, 5],
  [3, 6],
  [4, 7],
  [6, 10],
  [7, 12],
] as const;

/**
 * A walking bass, a note a beat: up or down the chord, and on beat 4 a semitone from the next root. Each bar
 * goes the way that ends closer to where the next one starts.
 */
function walk(chords: Chord[]): Pitch[][] {
  const [low, high] = [36, 57];
  let root = near(chords[0].root, 48);
  return chords.map((chord, i) => {
    if (last(chords, i)) return [root];
    const up = notesOver(root, ['1', third(chord), fifth(chord)]);
    const down = [
      root,
      ...[seventh(chord), fifth(chord)].map(tone => ({ ...notesOver(root, [tone])[0] })),
    ].map((note, n) => (n ? { ...note, step: note.step - 7 } : note));
    const next = chords[i + 1].root;
    const ways = [up, down].flatMap(line =>
      [-12, 0, 12].map(shift => {
        const arrival = near(next, midiOf(line[2]) + shift / 2),
          leap = Math.abs(midiOf(arrival) - midiOf(line[2]));
        return { line, arrival, leap: leap < 2 ? 12 : leap };
      }),
    );
    const inside = ways.filter(({ line, arrival }) =>
      [...line, arrival].every(n => midiOf(n) >= low && midiOf(n) <= high),
    );
    const { line, arrival } = inside.reduce((best, way) => (way.leap < best.leap ? way : best));
    // From the side where the line comes, unless that is the note it has just played.
    const under = above(arrival, [-1, -1]),
      over = above(arrival, [1, 1]);
    const from = midiOf(line[2]) < midiOf(arrival) ? [under, over] : [over, under];
    const approach = from.find(n => Math.abs(n.alter) < 2 && midiOf(n) !== midiOf(line[2])) ?? from[0];
    root = arrival;
    return [...line, approach];
  });
}

/** The clave of bossa nova over two bars: 1, "and" of 2 and 4; then 2 and "and" of 3. */
const clave = (notes: Pitch[], i: number): Bar =>
  i % 2
    ? [
        [REST, 'q'],
        [notes, 'q'],
        [REST, 'e'],
        [notes, 'e'],
        [REST, 'q'],
      ]
    : [
        [notes, 'q'],
        [REST, 'e'],
        [notes, 'e'],
        [REST, 'q'],
        [notes, 'q'],
      ];

export const coreScores = {
  // 1 · Campo harmônico
  'campo-triades': key => {
    const tonic = near(degreeRoot(key, 1), 59);
    const steps = climb.map(path => ({
      root: scaleNote(key, tonic, path),
      chord: triad(key, degreeAt(path)),
    }));
    return {
      right: inPairs(steps, ({ root, chord }) => notesOver(root, all(chord))),
      left: inPairs(steps, ({ root }) => [{ ...root, step: root.step - 7 }]),
      chords: pairsOf(steps.map(s => s.chord)),
    };
  },
  'nota-por-nota': key => {
    const tonic = near(degreeRoot(key, 1), 59);
    const steps = climb.slice(0, 8).map(path => ({
      root: scaleNote(key, tonic, path),
      chord: triad(key, degreeAt(path)),
    }));
    return {
      right: steps.map(({ root, chord }, i) => {
        const [one, two, three] = notesOver(root, all(chord));
        return last(steps, i)
          ? whole([one, two, three])
          : eighths([one, two, three, two, one, two, three, two]);
      }),
      left: steps.map(({ root }) => whole([{ ...root, step: root.step - 7 }])),
      chords: singles(steps.map(s => s.chord)),
    };
  },
  inversoes: key => {
    const chords = triads(key, 1, 4, 5, 1);
    const up = (notes: Pitch[]) => [...notes.slice(1), above(notes[0], [7, 12])];
    return {
      right: chords.flatMap((chord, i) => {
        const root = closed(chord, 60),
          first = up(root);
        return [halves(root, first), last(chords, i) ? whole(root) : halves(up(first), first)];
      }),
      left: chords.flatMap(chord => [whole([bass(chord)]), whole([bass(chord)])]),
      chords: chords.flatMap(chord => [[chord], [null]]),
    };
  },

  // 2 · Acordes com sétima
  'campo-tetrades': key =>
    split(
      key,
      c => ['1', seventh(c)],
      c => [third(c), fifth(c)],
    ),
  'mao-aberta': key =>
    split(
      key,
      c => ['1', fifth(c)],
      c => [third(c), seventh(c)],
    ),
  'arpejo-setimas': key => {
    const tonic = near(degreeRoot(key, 1), BASS);
    const steps = nearby.slice(0, 8).map(path => ({
      root: scaleNote(key, tonic, path),
      chord: tetrad(key, degreeAt(path)),
    }));
    return {
      right: steps.map(({ root, chord }, i) => {
        const notes = notesOver(above(root, [7, 12]), [...all(chord), '8']);
        return last(steps, i)
          ? whole(notes.slice(0, 4))
          : eighths([0, 1, 2, 3, 4, 3, 2, 1].map(at => notes[at]));
      }),
      left: steps.map(({ root }) => whole([root])),
      chords: singles(steps.map(s => s.chord)),
    };
  },

  // 3 · Funções e progressões
  'um-quatro-cinco': key => {
    const chords = triads(key, 1, 4, 5, 1, 1, 4, 5, 1);
    return {
      right: lead(chords, all, RIGHT).map((hand, i) => (last(chords, i) ? whole(hand) : halves(hand))),
      left: chords.map(chord => whole([bass(chord)])),
      chords: singles(chords),
    };
  },
  'quatro-acordes': key => {
    const chords = triads(key, 1, 5, 6, 4, 1, 5, 4, 1);
    return {
      right: lead(chords, all, RIGHT).map((hand, i) =>
        last(chords, i) ? whole(hand) : quarters(hand, hand, hand, hand),
      ),
      left: chords.map((chord, i) => (last(chords, i) ? whole([bass(chord)]) : halves([bass(chord)]))),
      chords: singles(chords),
    };
  },
  'volta-completa': key => {
    const chords = sevenths(key, 1, 6, 2, 5, 3, 6, 2, 5, 1, 6, 2, 5, 1, 4, 1);
    return {
      right: inPairs(lead(chords, upper, RIGHT), hand => hand),
      left: inPairs(bassLine(chords), note => [note]),
      chords: pairsOf(chords),
    };
  },

  // 4 · II–V–I
  'notas-guia': key => twoFiveOne(inKey(key), guides, [0, 1]),
  conchas: key => {
    const chords = inKey(key),
      [two, five, one] = chords;
    const line = bassLine(chords);
    const root = near(two.root, 67);
    const low = near(five.root, midiOf(root) - 7);
    const [third1, fifth1, seventh1] = notesOver(near(one.root, midiOf(root) - 2), upper(one));
    const melody: Bar[] = [
      quarters(...notesOver(root, all(two)).map(n => [n])),
      quarters(...notesOver(low, ['10', '8', 'b7', '5']).map(n => [n])),
      quarters([third1], [fifth1], [seventh1], [fifth1]),
      whole([third1]),
    ];
    const shells = (kinds: ((c: Chord) => Tone)[]) =>
      chords.map((chord, i) => notesOver(line[i], ['1', kinds[i](chord)]));
    const round = (hands: Pitch[][]) => [hands[0], hands[1], hands[2], hands[2]].map(whole);
    return {
      right: [...melody, ...melody],
      left: [...round(shells([seventh, third, seventh])), ...round(shells([third, seventh, third]))],
      chords: [...chords, null, ...chords, null].map(chord => [chord]),
    };
  },
  'acorde-cheio': key => {
    const score = twoFiveOne(inKey(key), upper, [0, 1]);
    return { ...score, right: score.right.map((bar, i) => (i % 4 === 3 ? bar : charleston(bar[0][0]))) };
  },
  'tres-tons': key => {
    const bars = [0, -2, -4, 0].flatMap(semitones => {
      const [two, five, one] = inKey(keyFrom(key, semitones));
      return [[two, five], [one]];
    });
    const chords = bars.flat();
    const hands = lead(chords, guides, RIGHT),
      line = bassLine(chords);
    let at = 0;
    const write = (notes: (i: number) => Pitch[]) => {
      at = 0;
      return bars.map(bar => (bar.length === 1 ? whole(notes(at++)) : halves(notes(at++), notes(at++))));
    };
    return { right: write(i => hands[i]), left: write(i => [line[i]]), chords: bars };
  },

  // 5 · Que acorde tocar
  alegria: key => {
    const [one, five] = triads(key, 1, 5);
    const chords = [[one], [five], [one], [one, five], [one], [five], [one], [five, one]];
    return { right: tune(key, ODE), left: blocks(chords, all), chords };
  },
  estrelinha: key => {
    const [one, four] = triads(key, 1, 4),
      five = tetrad(key, 5);
    const start = [[one], [four, one], [four, one], [five, one]];
    const chords = [...start, [one, four], [one, five], [one, four], [one, five], ...start];
    return { right: tune(key, STAR), left: blocks(chords, three), chords };
  },
  'estrelinha-jazz': key => {
    const [one, two, three, four, five, six] = sevenths(key, 1, 2, 3, 4, 5, 6);
    const start = [
      [one, three],
      [four, three],
      [two, six],
      [two, five, one, null],
    ];
    const chords = [...start, [one, two], [three, five], [three, two], [six, five], ...start];
    const played = chords.map(bar => bar.filter(c => c !== null));
    const line = bassLine(played.flat());
    let at = 0;
    // The melody often has the root of the major chords: the seventh would rub against it.
    const shell = (chord: Chord) =>
      notesOver(line[at++], ['1', chord.quality === 'maj7' ? third(chord) : seventh(chord)]);
    return {
      right: tune(key, STAR),
      left: played.map((bar): Bar => {
        const hands = bar.map(shell);
        return hands.length === 3
          ? [
              [hands[0], 'q'],
              [hands[1], 'q'],
              [hands[2], 'h'],
            ]
          : halves(hands[0], hands[1]);
      }),
      chords,
    };
  },
  santos: key => {
    const [one, four] = triads(key, 1, 4),
      five = tetrad(key, 5),
      seven = seventhOn(key, 1);
    const chords = [one, one, one, one, one, one, one, five, one, one, seven, four, four, one, five, one];
    return { right: tune(key, SAINTS), left: stride(chords), chords: singles(chords) };
  },

  // 6 · Acompanhamentos
  bloco: key => {
    const chords = triads(key, ...loop);
    return {
      right: lead(chords, all, RIGHT).map((hand, i) =>
        last(chords, i) ? whole(hand) : quarters(hand, hand, hand, hand),
      ),
      left: chords.map((chord, i) => {
        const [root, fifthNote] = notesOver(bass(chord), ['1', fifth(chord)]);
        return last(chords, i) ? whole([root]) : halves([root], [fifthNote]);
      }),
      chords: singles(chords),
    };
  },
  balada: key => {
    const chords = triads(key, ...loop);
    return {
      right: lead(chords, all, [62, 81]).map((hand, i) => (last(chords, i) ? whole(hand) : halves(hand))),
      left: chords.map((chord, i): Bar => {
        const [root, fifthNote, octave] = notesOver(near(chord.root, 43), ['1', fifth(chord), '8']);
        return last(chords, i)
          ? whole([root])
          : [
              [[root], 'q.'],
              [[fifthNote], 'e'],
              [[octave], 'h'],
            ];
      }),
      chords: singles(chords),
    };
  },
  arpejo: key => pattern(key, c => ['1', fifth(c), '8', tenth(c), '8', fifth(c), '8', fifth(c)], 43),
  alberti: key => pattern(key, c => [...alberti(c), ...alberti(c)], 50),
  valsa: key => {
    const chords = triads(key, ...loop);
    const hands = lead(chords, all, OFFBEAT);
    return {
      meter: '3/4',
      right: long(chords, 'h.'),
      left: chords.map((chord, i): Bar => {
        const root = [bass(chord, LOW_BASS)];
        return last(chords, i) ? [[root, 'h.']] : quarters(root, hands[i], hands[i]);
      }),
      chords: singles(chords),
    };
  },
  stride: key => {
    const chords = triads(key, ...loop);
    return { right: long(chords), left: stride(chords), chords: singles(chords) };
  },
  'alegria-alberti': key => {
    const [one, five] = triads(key, 1, 5);
    const chords = [[one], [five], [one], [one, five], [one], [five], [one], [five, one]];
    return {
      right: tune(key, ODE),
      left: chords.map((bar, i) => {
        const figures = (bar.length === 1 ? [bar[0], bar[0]] : bar).map(chord =>
          notesOver(near(chord.root, 48), alberti(chord)),
        );
        return last(chords, i)
          ? [...eighths(figures[0]), [[figures[1][0]], 'h'] as Figure]
          : eighths(figures.flat());
      }),
      chords,
    };
  },

  // 7 · Blues e ritmo
  'blues-base': key => {
    const chords = blues(key),
      line = bassLine(chords);
    return {
      right: lead(chords, guides, RIGHT).map((hand, i) => (last(chords, i) ? whole(hand) : halves(hand))),
      left: line.map(note => whole([note])),
      chords: singles(chords),
    };
  },
  charleston: key => {
    const chords = sevenths(key, 1, 6, 2, 5, 3, 6, 2, 5, 1);
    const line = bassLine(chords);
    return {
      right: lead(chords, guides, RIGHT).map((hand, i) => (last(chords, i) ? whole(hand) : charleston(hand))),
      left: line.map((note, i) => (last(chords, i) ? whole([note]) : inTwo(chords[i], note))),
      chords: singles(chords),
    };
  },
  'escala-blues': key => {
    const tonic = near(degreeRoot(key, 1), 66);
    const up = bluesScale.map(tone => above(tonic, tone));
    const run = (notes: Pitch[]): Bar => [...eighths(notes), [REST, 'e']];
    const chords = ([1, 1, 4, 1, 5, 4, 1, 1] as Degree[]).map(degree => seventhOn(key, degree));
    const line = bassLine(chords);
    return {
      right: chords.map((_, i) => (last(chords, i) ? whole([up[0]]) : run(i % 2 ? [...up].reverse() : up))),
      left: chords.map((chord, i) => whole(notesOver(line[i], ['1', seventh(chord)]))),
      chords: singles(chords),
    };
  },
  'blues-jazz': key => {
    const bars = jazzBlues(key),
      chords = bars.flat();
    const hands = lead(chords, guides, RIGHT),
      line = bassLine(chords);
    let at = 0;
    const places = bars.map(bar => bar.map(() => at++));
    return {
      right: places.map(([a, b]) => (b === undefined ? charleston(hands[a]) : halves(hands[a], hands[b]))),
      left: places.map(([a, b]) =>
        b === undefined ? inTwo(chords[a], line[a]) : halves([line[a]], [line[b]]),
      ),
      chords: bars,
    };
  },

  // 8 · Sem a tônica, e o tom menor
  'sem-tonica-a': key => {
    const score = twoFiveOne(inKey(key), rootless, [0, 0]);
    return { ...score, right: score.right.map((bar, i) => (i > 3 && i < 7 ? charleston(bar[0][0]) : bar)) };
  },
  'sem-tonica-b': key => {
    const score = twoFiveOne(inKey(key), rootless, [2, 2]);
    return { ...score, right: score.right.map((bar, i) => (i > 3 && i < 7 ? charleston(bar[0][0]) : bar)) };
  },
  'duas-maos': key => {
    const [two, five, one] = inKey(key);
    const chords = [two, five, one, one, two, five, one, one];
    const colour = (chord: Chord) => [fifth(chord), '9'] as Tone[];
    const left = [0, 1].flatMap(start => lead(chords.slice(0, 4), guides, [45, 61], start));
    return {
      right: [1, 0].flatMap(start => lead(chords.slice(0, 4), colour, [62, 82], start)).map(whole),
      left: left.map(whole),
      chords: chords.map((chord, i) => [i % 4 === 3 ? null : chord]),
    };
  },
  'campo-menor': key => {
    const tonic = near(degreeRoot(key, 6), BASS);
    const steps = nearby.map(path => {
      const chord = minorTetrad(key, degreeAt(path));
      return { root: near(chord.root, midiOf(scaleNote(key, tonic, path))), chord };
    });
    return {
      left: inPairs(steps, ({ root, chord }) => notesOver(root, ['1', seventh(chord)])),
      right: inPairs(steps, ({ root, chord }) =>
        notesOver(above(root, [7, 12]), [third(chord), fifth(chord)]),
      ),
      chords: pairsOf(steps.map(s => s.chord)),
    };
  },
  'dois-cinco-menor': key => twoFiveOne(minorTwoFive(key), minorHand, [0, 1]),

  // 9 · Cores do jazz
  'em-cadeia': key => {
    const [one, two, three, five] = sevenths(key, 1, 2, 3, 5);
    const bars = [[one], [dominantOf(two)], [two], [five], [three], [dominantOf(two)], [two, five], [one]];
    const chords = bars.flat();
    const hands = lead(chords, guides, RIGHT),
      line = bassLine(chords);
    let at = 0;
    const places = bars.map(bar => bar.map(() => at++));
    const write = (notes: (i: number) => Pitch[]) =>
      places.map(([a, b], i) =>
        b !== undefined || !last(places, i) ? halves(notes(a), notes(b ?? a)) : whole(notes(a)),
      );
    return { right: write(i => hands[i]), left: write(i => [line[i]]), chords: bars };
  },
  'sub-cinco': key => {
    const [two, , one] = inKey(key);
    return twoFiveOne([two, substituteTo(one), one], upper, [0, 1]);
  },
  'baixo-andando': key => {
    const [one, two, three, five] = sevenths(key, 1, 2, 3, 5),
      six = dominantOf(two);
    const chords = [one, six, two, five, three, six, two, five, one];
    return {
      right: lead(chords, guides, RIGHT).map(whole),
      left: walk(chords).map((notes): Bar =>
        notes.length === 1 ? whole(notes) : quarters(...notes.map(n => [n])),
      ),
      chords: singles(chords),
    };
  },
  bossa: key => {
    const [one, two, three, five] = sevenths(key, 1, 2, 3, 5);
    const chords = [one, one, two, five, three, dominantOf(two), two, five, one];
    const line = bassLine(chords);
    return {
      right: lead(chords, upper, RIGHT).map((hand, i) => (last(chords, i) ? whole(hand) : clave(hand, i))),
      left: chords.map((chord, i): Bar => {
        const [root, fifthNote] = notesOver(line[i], ['1', fifth(chord)]);
        return last(chords, i)
          ? whole([root])
          : [
              [[root], 'q.'],
              [[fifthNote], 'e'],
              [[fifthNote], 'q.'],
              [[root], 'e'],
            ];
      }),
      chords: chords.map((chord, i) => [i === 1 ? null : chord]),
    };
  },
} satisfies Record<string, (key: string) => Score>;

/** IIm7(b5), V7(b9) and Im6 in the relative minor. */
export function minorTwoFive(key: string): Chord[] {
  const [two, five, one] = ([2, 5, 1] as Degree[]).map(degree => minorTetrad(key, degree));
  return [two, { ...five, quality: 'dom7b9' }, { ...one, quality: 'min6' }];
}
/** Three notes that move by step: the dominant shows its ninth instead of its fifth. */
export const minorHand = (chord: Chord): Tone[] =>
  chord.quality === 'dom7b9' ? ['3', 'b7', 'b9'] : [third(chord), fifth(chord), seventh(chord)];
