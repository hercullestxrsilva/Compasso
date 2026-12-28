import { chordText, keyName, pitchName, type Pitch } from '../sightreading/music';
import {
  above,
  degreeRoot,
  dominantOf,
  inCircle,
  nameOf,
  near,
  plain,
  qualityName,
  seventhOn,
  substituteTo,
  tetrad,
  toneOf,
  type Chord,
  type Degree,
  type Quality,
} from './chords';
import { byEar, choose, playChord, roundOf, shuffle, type NotesQuestion, type Recipe } from './kit';
import { intervalOf, scaleForms, scaleOn, type ScaleForm } from './theory';

/** The scale that goes most directly with each chord of the key, and with two dominants from outside it. */
const scaleOf: readonly [Degree, ScaleForm][] = [
  [1, 'ionian'],
  [2, 'dorian'],
  [3, 'phrygian'],
  [4, 'lydian'],
  [5, 'mixolydian'],
  [6, 'aeolian'],
  [7, 'locrian'],
];
/** Triads over the third and the seventh of a dominant, and the colours that each one brings. */
export const upperTriads = [
  { quality: 'dom7s11', root: '2', colours: '9, ♯11 e 13' },
  { quality: 'dom13b9', root: '6', colours: '13, ♭9 e 3' },
  { quality: 'dom7alt', root: 'b6', colours: '♭13, 1 e ♯9' },
] as const satisfies readonly { quality: Quality; root: string; colours: string }[];
const names = (notes: readonly Pitch[]) => notes.map(pitchName).join(' – ');

export const jazzDrills = {
  // Extensões
  'toque-extensoes': (key, rng) => {
    const pool: [Degree, Quality][] = [
      [1, 'maj9'],
      [4, 'maj9'],
      [2, 'min9'],
      [6, 'min9'],
      [2, 'min11'],
      [5, 'dom9'],
      [5, 'dom13'],
      [5, 'dom7b9'],
    ];
    return shuffle(rng, pool).map(([degree, quality]) => {
      const chord: Chord = { root: degreeRoot(key, degree), quality };
      return playChord(chord, `Acorde ${qualityName(chord)}: cinco notas, em qualquer oitava`);
    });
  },
  'que-extensao': (key, rng) => {
    const pool: [Degree, string][] = [
      [1, '9'],
      [2, '9'],
      [2, '11'],
      [4, '#11'],
      [5, '9'],
      [5, '13'],
      [5, 'b9'],
      [5, '#11'],
      [6, '11'],
    ];
    return roundOf(rng, pool).map(([degree, tone]) => {
      const chord = tetrad(key, degree),
        note = pitchName(above(chord.root, intervalOf(tone)));
      const others = [1, 2, 3, 4, 5, 6, 7].map(d => pitchName(degreeRoot(key, d))).filter(n => n !== note);
      return choose(
        {
          prompt: `${chordText(tone)} de ${nameOf(chord)}`,
          about: 'Que nota é esta extensão?',
          explain: `A partir de ${pitchName(chord.root)}, ${chordText(tone)} é ${note}: a mesma letra da ${
            { '9': '2ª', '11': '4ª', '13': '6ª' }[tone.replace(/[b#]/, '')]
          }, uma oitava acima.`,
          topic: `${chordText(tone)} de ${nameOf(chord)}`,
        },
        shuffle(rng, [note, ...shuffle(rng, others).slice(0, 3)]),
        note,
      );
    });
  },
  'ouvido-extensoes': (key, rng) =>
    byEar(
      key,
      rng,
      ['dom9', 'dom7b9', 'dom13', 'dom7s11'],
      'Todos são dominantes. Ouça só a nota mais aguda: ela muda a cor.',
    ),

  // Vozes
  'triade-superior': (key, rng) => {
    const dominants = [seventhOn(key, 5), dominantOf(tetrad(key, 2)), seventhOn(key, 1)];
    const triadOver = (five: Chord, root: string) =>
      nameOf({ root: plain(above(five.root, intervalOf(root))), quality: 'major' });
    return roundOf(
      rng,
      dominants.flatMap(five => upperTriads.map(upper => ({ five, upper }))),
    ).map(({ five, upper }) => {
      const chord: Chord = { root: five.root, quality: upper.quality };
      const right = triadOver(five, upper.root);
      return choose(
        {
          prompt: nameOf(chord),
          about: 'A esquerda toca a terça e a sétima. Que tríade maior a direita põe por cima?',
          explain: `${right} sobre ${nameOf(five)} traz ${upper.colours}.`,
          topic: `tríade sobre ${nameOf(chord)}`,
        },
        shuffle(rng, ['2', '6', 'b6', '4']).map(root => triadOver(five, root)),
        right,
      );
    });
  },

  // Improvisação
  'escala-acorde': (key, rng) => {
    const pool = [
      ...scaleOf.map(([degree, form]) => ({ chord: tetrad(key, degree), form })),
      { chord: { root: degreeRoot(key, 5), quality: 'dom7alt' } as Chord, form: 'altered' as const },
      { chord: substituteTo(tetrad(key, 1)), form: 'lydian-dominant' as const },
    ];
    const forms = pool.map(p => p.form);
    return roundOf(rng, pool).map(({ chord, form }) => {
      const notes = scaleOn(chord.root, form),
        name = scaleForms[form][0];
      const others = shuffle(
        rng,
        forms.filter(f => f !== form),
      ).slice(0, 3);
      return choose(
        {
          prompt: nameOf(chord),
          about: `Em ${keyName(key)}, que escala vem primeiro para improvisar sobre este acorde?`,
          explain: `${pitchName(chord.root)} ${name}: ${names(notes)}.`,
          topic: `escala de ${nameOf(chord)}`,
        },
        shuffle(rng, [form, ...others]).map(f => scaleForms[f][0]),
        name,
      );
    });
  },
  'toque-alvo': (key, rng) => {
    const lines = [
      ['third', 'third', 'third', 'a terça de cada acorde'],
      ['seventh', 'seventh', 'seventh', 'a sétima de cada acorde'],
      ['seventh', 'third', 'seventh', 'sétima, terça e sétima'],
      ['third', 'seventh', 'third', 'terça, sétima e terça'],
    ] as const;
    const pool = [key, inCircle(key, -1)].flatMap(k => lines.map(tones => ({ k, tones })));
    return shuffle(rng, pool).map(({ k, tones: [a, b, c, about] }): NotesQuestion => {
      const chords = ([2, 5, 1] as Degree[]).map(d => tetrad(k, d));
      const notes = [a, b, c].map((kind, i) => {
        const root = chords[i].root;
        return near(above(root, intervalOf(toneOf(chords[i], kind))), 71);
      });
      return {
        kind: 'notes',
        prompt: chords.map(nameOf).join(' – '),
        about: `Toque ${about}, uma nota por acorde`,
        notes,
        explain: `${names(notes)}.`,
        topic: `${about} em ${keyName(k)}`,
      };
    });
  },
} satisfies Record<string, Recipe>;
