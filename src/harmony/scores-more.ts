import { midiOf, signatureAlter, type Pitch } from '../sightreading/music';
import {
  above,
  borrowed,
  circleKeys,
  degreeRoot,
  dominantOf,
  inCircle,
  near,
  notesOver,
  seventhOn,
  tetrad,
  toneOf,
  triad,
  type Chord,
  type Degree,
  type Quality,
  type Tone,
} from './chords';
import type { Bar, Score } from './score';
import {
  all,
  bassLine,
  charleston,
  eighths,
  fifth,
  halves,
  last,
  quarters,
  sevenths,
  singles,
  third,
  triads,
  twoFiveOne,
  whole,
} from './scores';
import { notesOf, scaleForms, scaleOn, type ScaleForm } from './theory';
import { guides, lead, RIGHT, upper, type Window } from './voicings';

/** The pages of the newer levels: foundations, circle of fifths, borrowed chords, open voicings and lines. */

/** Chords on the right and their basses on the left, one or two a bar. */
function page(bars: Chord[][], tonesOf: (chord: Chord) => readonly Tone[] = all): Score {
  const chords = bars.flat();
  const hands = lead(chords, tonesOf, RIGHT),
    line = bassLine(chords);
  let at = 0;
  const places = bars.map(bar => bar.map(() => at++));
  const write = (notes: (i: number) => Pitch[]) =>
    places.map(([a, b]) => (b === undefined ? whole(notes(a)) : halves(notes(a), notes(b))));
  return { right: write(i => hands[i]), left: write(i => [line[i]]), chords: bars };
}
/** Everything but the root when there are four notes; the whole triad when there are three. */
const hand = (chord: Chord) => (all(chord).length > 3 ? upper(chord) : all(chord));
const on = (key: string, degree: Degree, quality: Quality): Chord => ({
  root: degreeRoot(key, degree),
  quality,
});
/** Tonic and fifth, low enough for a line that starts around middle C. */
const open = (chord: Chord) => notesOver(near(chord.root, 44), ['1', fifth(chord)]);

/** Where the lines of a solo stay. */
const SOLO: Window = [58, 83];
/** A line over a chord, by its degrees, in the octave that is closest to the note before. */
function over(chord: Chord, formula: string, before?: Pitch) {
  const root = near(chord.root, 64);
  const ways = [-7, 0, 7]
    .map(steps => notesOf({ ...root, step: root.step + steps }, formula))
    .filter(notes => notes.every(n => midiOf(n) >= SOLO[0] && midiOf(n) <= SOLO[1]));
  const cost = (notes: Pitch[]) => Math.abs(midiOf(notes[0]) - (before ? midiOf(before) : 67));
  return ways.reduce((best, way) => (cost(way) < cost(best) ? way : best));
}
const twoFive = (key: string) => sevenths(key, 2, 5, 1);
/** Two rounds of II–V–I–I with a single line on the right. */
function solo(key: string, write: (chords: Chord[], turn: number) => Bar[]): Score {
  const round = twoFive(key),
    bars = [round[0], round[1], round[2], round[2]];
  const line = bassLine(round, [38, 50]);
  const left = [line[0], line[1], line[2], line[2]].map((root, i) =>
    whole(notesOver(root, ['1', fifth(bars[i])])),
  );
  return {
    right: [0, 1].flatMap(turn => write(round, turn)),
    left: [...left, ...left],
    chords: [0, 1].flatMap(() => bars.map((chord, i) => [i === 3 ? null : chord])),
  };
}
/** Thirds of the chords, each in the octave closest to the one before. */
function targets(chords: Chord[], start: number) {
  const list: Pitch[] = [];
  for (const chord of chords) {
    const before = list[list.length - 1];
    list.push(near(notesOver(near(chord.root, 60), [third(chord)])[0], before ? midiOf(before) : start));
  }
  return list;
}
/** Chord notes over a third that is already placed: the fifth and the octave of the root. */
const from = (chord: Chord, note: Pitch) => {
  const root = above(note, [-2, -(toneOf(chord, 'third') === '3' ? 4 : 3)]);
  return { up: notesOver(root, [fifth(chord), '8']), root };
};

/** The root of a chord closest to a note, so that a line does not leap to reach it. */
const rootBy = (chord: Chord, note: Pitch) => near(chord.root, midiOf(note));

export const moreScores = {
  // Fundamentos
  'intervalos-tonica': key => {
    const tonic = near(degreeRoot(key, 1), 65.5),
      scale = scaleOn(tonic, 'major');
    return {
      right: [...scale.slice(1).map(note => halves([tonic], [note])), whole([tonic])],
      left: Array.from({ length: 8 }, () => whole([{ ...tonic, step: tonic.step - 14 }])),
      chords: Array.from({ length: 8 }, (_, i) => [i ? null : triad(key, 1)]),
    };
  },
  pentatonicas: key => {
    const run = (degree: Degree, form: ScaleForm): Bar[] => {
      const [one, two, three, four, five, eight] = scaleOn(degreeRoot(key, degree), form, 64);
      return [
        eighths([one, two, three, four, five, eight, five, four]),
        quarters([three], [two], [one], [one]),
      ];
    };
    const list = [1, 4, 6, 1] as Degree[];
    return {
      right: [
        ...run(1, 'major-five'),
        ...run(4, 'major-five'),
        ...run(6, 'minor-five'),
        ...run(1, 'major-five'),
      ],
      left: list.flatMap(d => [whole(open(triad(key, d))), whole(open(triad(key, d)))]),
      chords: list.flatMap(d => [[triad(key, d)], [null]]),
    };
  },
  'modos-acordes': key => {
    const list: [Degree, ScaleForm][] = [
      [2, 'dorian'],
      [5, 'mixolydian'],
      [1, 'ionian'],
      [4, 'lydian'],
      [3, 'phrygian'],
      [6, 'aeolian'],
      [5, 'mixolydian'],
    ];
    const chords = [...list.map(([d]) => tetrad(key, d)), tetrad(key, 1)];
    return {
      right: [
        ...list.map(([degree, form], i) => {
          const notes = scaleOn(degreeRoot(key, degree), form, 64);
          return eighths(i % 2 ? [...notes].reverse() : notes);
        }),
        whole([scaleOn(degreeRoot(key, 1), 'ionian', 64)[0]]),
      ],
      left: chords.map(chord => whole(open(chord))),
      chords: singles(chords),
    };
  },
  'seis-triades': key => {
    const kinds: Quality[] = ['major', 'minor', 'diminished', 'major', 'augmented', 'sus4', 'sus2', 'major'];
    const root = near(degreeRoot(key, 1), 64);
    const chords = kinds.map(quality => on(key, 1, quality));
    return {
      right: chords.map(chord => whole(notesOver(root, all(chord)))),
      left: chords.map(() => whole([{ ...root, step: root.step - 14 }])),
      chords: singles(chords),
    };
  },

  // Círculo das quintas
  'volta-circulo': key => {
    const chords = Array.from({ length: circleKeys.length + 1 }, (_, i) => triad(inCircle(key, -i), 1));
    return page(Array.from({ length: 7 }, (_, i) => chords.slice(2 * i, 2 * i + 2)));
  },
  'ciclo-diatonico': key => page(singles(sevenths(key, 1, 4, 7, 3, 6, 2, 5, 1)), upper),
  'cadeia-quintas': key => {
    const chords = [
      tetrad(key, 1),
      ...([7, 3, 6, 2, 5] as Degree[]).map(degree => seventhOn(key, degree)),
      tetrad(key, 1),
      tetrad(key, 1),
    ];
    const line = bassLine(chords),
      hands = lead(chords, guides, RIGHT);
    return {
      right: hands.map((h, i) => (i > 5 ? whole(h) : charleston(h))),
      left: line.map(note => whole([note])),
      chords: chords.map((chord, i) => [last(chords, i) ? null : chord]),
    };
  },

  // Cadências, empréstimos e modulação
  cadencias: key => {
    const [one, two, four, five, six] = triads(key, 1, 2, 4, 5, 6),
      seven = seventhOn(key, 5);
    return page(
      [[four, seven], [one], [one, four], [one], [four, seven], [six], [two], [five], [two, seven], [one]],
      hand,
    );
  },
  emprestimos: key => {
    const [one, four] = triads(key, 1, 4);
    const [minor, three, six, seven, half] = (['IVm', '♭III', '♭VI', '♭VII', 'IIm7(♭5)'] as const).map(d =>
      borrowed(key, d),
    );
    return page(
      [[one], [four, minor], [one], [six, seven], [one], [three, four], [half, tetrad(key, 5)], [one]],
      hand,
    );
  },
  modulacao: key => {
    const next = inCircle(key, 1);
    const [one, four, six] = triads(key, 1, 4, 6);
    return page(
      [
        [one, four],
        [seventhOn(key, 5), one],
        // The sixth of this key is the second of the next one.
        [six, dominantOf(triad(next, 1))],
        [triad(next, 1)],
        [triad(next, 2), dominantOf(triad(next, 1))],
        [triad(next, 1)],
        [seventhOn(key, 5)],
        [one],
      ],
      hand,
    );
  },

  // Extensões e vozes
  nonas: key => {
    const chords = [on(key, 2, 'min9'), on(key, 5, 'dom13'), on(key, 1, 'maj9')];
    const tones = (chord: Chord): Tone[] =>
      chord.quality === 'dom13'
        ? ['b7', '9', '10', '13']
        : [third(chord), fifth(chord), toneOf(chord, 'seventh'), '9'];
    return twoFiveOne(chords, tones, [0, 2]);
  },
  'drop-2': key => {
    const chords = sevenths(key, 1, 6, 2, 5, 3, 6, 2, 5, 1);
    // Four notes side by side; the second one from the top goes down an octave, to the other hand.
    const closedHands = lead(chords, all, [58, 79]);
    return {
      right: closedHands.map(([a, b, , d], i) => (last(chords, i) ? whole([a, b, d]) : halves([a, b, d]))),
      left: closedHands.map(([, , c]) => whole([{ ...c, step: c.step - 7 }])),
      chords: singles(chords),
    };
  },
  quartal: key => {
    const low = near(degreeRoot(key, 2), 49);
    // Three fourths and a third: the shape of the modal jazz of the end of the 1950s.
    const shape = (up: boolean) => {
      const root = up ? above(low, [1, 2]) : low;
      return { left: notesOver(root, ['1', '4', 'b7']), right: notesOf(root, 'b10 12') };
    };
    const [home, away] = [shape(false), shape(true)];
    const chords = [on(key, 2, 'min11'), on(key, 3, 'min11')];
    const bars = [0, 1, 2, 3, 4, 5, 6, 7];
    return {
      right: bars.map(i =>
        i === 7 ? whole(home.right) : i % 2 ? charleston(home.right) : halves(away.right, home.right),
      ),
      left: bars.map(i =>
        i === 7 ? whole(home.left) : i % 2 ? charleston(home.left) : halves(away.left, home.left),
      ),
      chords: bars.map(i => (i % 2 ? [chords[0]] : [chords[1], chords[0]])),
    };
  },
  estruturas: key => {
    const colours: Record<string, readonly Tone[]> = {
      dom7s11: ['9', '#11', '13'],
      dom13b9: ['b9', '10', '13'],
      dom7alt: ['8', '#9', 'b13'],
    };
    const bars = (['dom7s11', 'dom13b9', 'dom7alt'] as const).flatMap(quality => [
      tetrad(key, 2),
      on(key, 5, quality),
      tetrad(key, 1),
    ]);
    const top = (chord: Chord) => colours[chord.quality] ?? [fifth(chord), toneOf(chord, 'seventh'), '9'];
    return {
      right: lead(bars, top, [62, 82]).map(whole),
      left: lead(bars, guides, [46, 61]).map(whole),
      chords: singles(bars),
    };
  },

  // Improvisação
  'arpejo-dois-cinco': key =>
    solo(key, ([two, five, one], turn) => {
      const first = over(two, turn ? 'b7 5 b3 1 b3 5 b7 5' : '1 b3 5 b7 9 b7 5 b3');
      const second = over(five, turn ? '3 5 b7 5 3 1 3 5' : '3 5 b7 9 8 b7 5 b7', first[7]);
      const third = over(one, turn ? '7 5 3 5 7 9 7 5' : '3 5 7 9 7 5 3 5', second[7]);
      return [eighths(first), eighths(second), eighths(third), whole([over(one, '3', third[7])[0]])];
    }),
  'notas-alvo': key =>
    solo(key, (chords, turn) => {
      const list = targets(chords, turn ? 72 : 67);
      return [
        ...chords.map((chord, i): Bar => {
          const { up } = from(chord, list[i]);
          // A semitone under the next third, and from above in the second round.
          const end = last(chords, i) ? up[0] : above(list[i + 1], turn ? [1, 1] : [-1, -1]);
          return quarters([list[i]], [up[0]], [rootBy(chord, end)], [end]);
        }),
        whole([list[2]]),
      ];
    }),
  cerco: key =>
    solo(key, (chords, turn) => {
      const list = targets(chords, turn ? 72 : 67);
      return [
        ...chords.map((chord, i): Bar => {
          const { up } = from(chord, list[i]);
          if (last(chords, i)) return halves([list[i]], [up[0]]);
          const next = list[i + 1];
          // The neighbour of the scale above it, and then a semitone below.
          const high = { step: next.step + 1, alter: signatureAlter(key, next.step + 1) };
          return [
            [[list[i]], 'q'],
            [[up[0]], 'q'],
            [[rootBy(chord, high)], 'q'],
            [[high], 'e'],
            [[above(next, [-1, -1])], 'e'],
          ];
        }),
        whole([list[2]]),
      ];
    }),
  bebop: key =>
    solo(key, ([two, five, one], turn) => {
      const first = over(two, turn ? '1 b3 5 b7 8 b7 5 4' : scaleForms.dorian[1]);
      // The major seventh between the root and the minor one keeps the chord notes on the beats.
      const second = over(five, '8 7 b7 6 5 4 3 2', first[7]);
      const end = over(one, '5 3', second[7]);
      return [
        eighths(first),
        eighths(second),
        halves([end[0]], [end[1]]),
        whole([over(one, '1', end[1])[0]]),
      ];
    }),
} satisfies Record<string, (key: string) => Score>;
