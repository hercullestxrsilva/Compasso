import { keyName, midiOf, pitchName, type Pitch } from '../sightreading/music';
import {
  borrowed,
  borrowedDegrees,
  chordTones,
  closed,
  degreeRoot,
  inCircle,
  nameOf,
  near,
  numeralOf,
  numerals,
  qualityName,
  roleNames,
  roleOf,
  scaleNote,
  tetrad,
  triad,
  type Chord,
  type Degree,
} from './chords';
import {
  choose,
  fieldOf,
  joined,
  melodyFor,
  pick,
  playChord,
  roundOf,
  shuffle,
  told,
  type NotesQuestion,
  type PlayQuestion,
  type Recipe,
  type Rng,
} from './kit';
import { minorTwoFive } from './scores';
import { bass, lead } from './voicings';

/**
 * Functional ear training: a cadence sets the key, and what is heard next is named by its place in it. The same
 * degree feels the same in every key, so what is learned in one goes to the other eleven.
 */
const triads = (key: string, list: readonly number[]) => list.map(d => triad(key, d as Degree));
/** Chords as an accompaniment: a bass, and a hand that moves as little as it can. */
export function voiced(chords: Chord[]) {
  const hands = lead(chords, chordTones, [57, 76]);
  return chords.map((chord, i) => [midiOf(bass(chord)), ...hands[i].map(midiOf)]);
}
const cadence = (key: string) => voiced([...triads(key, [1, 4]), tetrad(key, 5), triad(key, 1)]);
const home = (key: string) => voiced([triad(key, 1)]);
const SILENCE: number[] = [];

/** A degree of the scale on the two octaves of the screen: 1 to 8. */
const placed = (key: string, degree: number) => scaleNote(key, near(degreeRoot(key, 1), 65.5), degree);
const line = (key: string, path: readonly number[]) => path.map(degree => placed(key, degree));
const sung = (notes: readonly Pitch[]) => notes.map(n => [midiOf(n)]);
const names = (notes: readonly Pitch[]) => notes.map(pitchName).join(' – ');
/** A tune of steps and small leaps, inside the octave, that ends on one of the degrees asked for. */
function phrase(rng: Rng, length: number, ends: readonly number[]) {
  for (;;) {
    const path = [pick(rng, [1, 3, 5])];
    while (path.length < length) {
      const next = path[path.length - 1] + pick(rng, [-2, -1, -1, 1, 1, 2]);
      if (next >= 1 && next <= 8) path.push(next);
    }
    if (ends.includes(path[path.length - 1])) return path;
  }
}
const REST = [1, 3, 5, 8];
const half = (rng: Rng) => shuffle(rng, [true, true, true, true, false, false, false, false]);

function degreesByEar(key: string, rng: Rng, pool: readonly number[], about: string) {
  return roundOf(rng, pool).map(degree => {
    const note = placed(key, degree);
    return choose(
      {
        prompt: 'Que grau é este?',
        about,
        sound: [...cadence(key), SILENCE, [midiOf(note)]],
        explain: `Era o ${degree}: ${pitchName(note)} em ${keyName(key)}.`,
        topic: `grau ${degree} de ouvido`,
      },
      pool.map(String),
      String(degree),
    );
  });
}

const progressions = {
  'I–IV–V–I': [1, 4, 5, 1],
  'I–V–VI–IV': [1, 5, 6, 4],
  'I–VI–IV–V': [1, 6, 4, 5],
  'I–IV–I–V': [1, 4, 1, 5],
} as const;
const cadences = {
  'Perfeita (V–I)': [1, 4, 5, 1],
  'Plagal (IV–I)': [1, 6, 4, 1],
  'Deceptiva (V–VI)': [1, 4, 5, 6],
  'Suspensa (para no V)': [1, 6, 4, 5],
} as const;
const cadenceText: Record<keyof typeof cadences, string> = {
  'Perfeita (V–I)': 'a dominante resolve na tônica, o ponto final',
  'Plagal (IV–I)': 'a subdominante volta direto para a tônica, o “amém”',
  'Deceptiva (V–VI)': 'a dominante promete o I e chega ao VI',
  'Suspensa (para no V)': 'a frase para na tensão, como uma vírgula',
};
const cadenceNames = Object.keys(cadences) as (keyof typeof cadences)[];

export const earDrills = {
  // Sentir o tom
  'tonica-ouvido': (key, rng) =>
    half(rng).map(rests => {
      const notes = line(key, phrase(rng, 4, rests ? [1, 8] : [2, 4, 6, 7]));
      const end = pitchName(notes[notes.length - 1]);
      return choose(
        {
          prompt: 'Como a frase terminou?',
          about: 'Os acordes mostram o tom. Depois, ouça só a última nota: ela está em casa?',
          sound: [...cadence(key), SILENCE, ...sung(notes)],
          explain: rests ? `Terminou em ${end}, a tônica.` : `Terminou em ${end}, que ainda pede para andar.`,
          topic: rests ? 'final na tônica' : 'final fora da tônica',
        },
        ['Repousou na tônica', 'Ficou no ar'],
        rests ? 'Repousou na tônica' : 'Ficou no ar',
      );
    }),
  'graus-estaveis': (key, rng) =>
    degreesByEar(key, rng, [1, 3, 5], 'O 1 é a casa; o 3 dá a cor do tom; o 5 é firme e aberto.'),
  'graus-ouvido': (key, rng) =>
    degreesByEar(
      key,
      rng,
      [1, 2, 3, 4, 5, 6, 7],
      'Cante a nota e siga até a tônica pelo caminho mais curto, contando os passos.',
    ),
  'toque-grau': (key, rng) =>
    roundOf(rng, [1, 2, 3, 4, 5, 6, 7, 8]).map((degree): NotesQuestion => {
      const note = placed(key, degree);
      return {
        kind: 'notes',
        prompt: 'Ache a nota',
        about: `${keyName(key)}: depois dos acordes soa uma nota. Toque-a.`,
        sound: [...cadence(key), SILENCE, [midiOf(note)]],
        notes: [note],
        explain: `Era ${pitchName(note)}, o ${degree > 7 ? '1, na oitava' : degree}.`,
        topic: `grau ${degree > 7 ? 1 : degree} no teclado`,
      };
    }),

  // Acordes e baixo
  'funcao-ouvido': (key, rng) =>
    roundOf(rng, [1, 6, 4, 2, 5, 7] as Degree[]).map(degree => {
      const chord = triad(key, degree),
        role = roleNames[roleOf(degree)];
      return choose(
        {
          prompt: 'Que função tem o último acorde?',
          about: 'Repouso, movimento ou tensão: compare com o acorde de tônica que veio antes.',
          sound: [...cadence(key), SILENCE, ...voiced([chord])],
          explain: `Era ${nameOf(chord)}, o ${numerals[degree - 1]}: ${role.toLowerCase()}.`,
          topic: `${numerals[degree - 1]} de ouvido`,
        },
        Object.values(roleNames),
        role,
      );
    }),
  'baixo-ouvido': (key, rng) =>
    shuffle(rng, [
      [1, 4, 5, 1],
      [1, 6, 4, 5],
      [1, 5, 6, 4],
      [1, 6, 2, 5],
      [1, 3, 4, 5],
      [1, 4, 2, 5],
      [1, 2, 5, 1],
      [1, 5, 4, 1],
    ]).map((path): NotesQuestion => {
      const chords = triads(key, path);
      return {
        kind: 'notes',
        prompt: 'Toque o baixo',
        about: `Quatro acordes em ${keyName(key)}. Siga a nota mais grave e toque-a, uma por acorde.`,
        sound: voiced(chords),
        pace: 1,
        notes: line(key, path),
        explain: `${path.map(d => numerals[d - 1]).join('–')}: ${chords.map(nameOf).join(', ')}.`,
        topic: `baixo de ${path.map(d => numerals[d - 1]).join('–')}`,
      };
    }),
  'progressao-ouvido': (key, rng) => {
    const list = Object.keys(progressions) as (keyof typeof progressions)[];
    return roundOf(rng, list).map(name => {
      const chords = triads(key, progressions[name]);
      return choose(
        {
          prompt: 'Que progressão é esta?',
          about: 'Siga o baixo: ele diz quase tudo.',
          sound: voiced(chords),
          pace: 1,
          explain: `Era ${name}: ${chords.map(nameOf).join(' – ')}.`,
          topic: name,
        },
        list,
        name,
      );
    });
  },

  // Melodias
  eco: (key, rng) =>
    Array.from({ length: 8 }, (): NotesQuestion => {
      const notes = line(key, phrase(rng, 3, [1, 2, 3, 4, 5, 6, 7, 8]));
      return {
        kind: 'notes',
        prompt: 'Repita as três notas',
        about: `${keyName(key)}. A primeira é ${pitchName(notes[0])}.`,
        sound: [...home(key), SILENCE, ...sung(notes)],
        notes,
        explain: `${names(notes)}.`,
        topic: names(notes),
      };
    }),
  'frase-ouvido': (key, rng) =>
    Array.from({ length: 8 }, (): NotesQuestion => {
      const path = phrase(rng, 6, REST),
        notes = line(key, path);
      return {
        kind: 'notes',
        prompt: 'Toque a frase',
        about: `${keyName(key)}, seis notas. Cante antes de tocar.`,
        sound: [...cadence(key), SILENCE, ...sung(notes)],
        notes,
        explain: `${names(notes)}. Graus: ${path.map(d => (d > 7 ? 1 : d)).join(' ')}.`,
        topic: names(notes),
      };
    }),
  'harmonize-ouvido': (key, rng) => {
    const options = [triad(key, 1), triad(key, 4), tetrad(key, 5)];
    return roundOf(rng, options).map(chord => {
      const { line: tune, strong } = melodyFor(
        key,
        rng,
        chord,
        options.filter(c => c !== chord),
      );
      return choose(
        {
          prompt: 'Que acorde combina?',
          about: 'Ouça a tônica e a melodia. A 1ª e a 3ª nota caem nos tempos fortes.',
          sound: [...home(key), SILENCE, ...sung(tune)],
          explain: `${names(tune)}: nos tempos fortes, ${[...new Set(strong.map(pitchName))].join(' e ')} são de ${nameOf(chord)}.`,
          topic: `melodia ouvida sobre ${nameOf(chord)}`,
        },
        options.map(nameOf),
        nameOf(chord),
      );
    });
  },
  'transpor-ouvido': (key, rng) =>
    roundOf(rng, [1, -1, 2, -2]).map((steps): NotesQuestion => {
      const path = phrase(rng, 4, REST),
        other = inCircle(key, steps),
        notes = line(other, path);
      return {
        kind: 'notes',
        prompt: `Agora em ${keyName(other)}`,
        about: `A frase soa em ${keyName(key)}. Toque-a em ${keyName(other)}, começando por ${pitchName(notes[0])}.`,
        sound: [...home(key), SILENCE, ...sung(line(key, path))],
        notes,
        explain: `Graus ${path.map(d => (d > 7 ? 1 : d)).join(' ')}: ${names(notes)}.`,
        topic: `transpor para ${keyName(other)}`,
      };
    }),
  modulou: (key, rng) => {
    const twoFive = (k: string) => [tetrad(k, 2), tetrad(k, 5), triad(k, 1)];
    const ways = [
      ['Ficou no mesmo tom', twoFive(key), keyName(key)],
      ['Foi para o tom do V', twoFive(inCircle(key, 1)), keyName(inCircle(key, 1))],
      ['Foi para o tom do IV', twoFive(inCircle(key, -1)), keyName(inCircle(key, -1))],
      ['Foi para o relativo menor', minorTwoFive(key), `${pitchName(degreeRoot(key, 6))} menor`],
    ] as const;
    return roundOf(rng, ways).map(way => {
      const [name, end, where] = way;
      return choose(
        {
          prompt: 'O tom mudou?',
          about: 'Guarde a tônica do começo e compare com o último acorde.',
          sound: voiced([...triads(key, [1, 4, 5, 1]), ...end]),
          pace: 0.9,
          explain: `${name}: terminou em ${where}, com ${end.map(nameOf).join(' – ')}.`,
          topic: name.toLowerCase(),
        },
        ways.map(([n]) => n),
        name,
      );
    });
  },

  // Cadências, empréstimos e modulação
  'que-cadencia': (key, rng) => {
    const pool = [
      [tetrad(key, 5), triad(key, 1), 'Perfeita (V–I)'],
      [tetrad(key, 5), tetrad(key, 1), 'Perfeita (V–I)'],
      [triad(key, 4), triad(key, 1), 'Plagal (IV–I)'],
      [borrowed(key, 'IVm'), triad(key, 1), 'Plagal (IV–I)'],
      [tetrad(key, 5), triad(key, 6), 'Deceptiva (V–VI)'],
      [tetrad(key, 5), tetrad(key, 6), 'Deceptiva (V–VI)'],
      [triad(key, 2), triad(key, 5), 'Suspensa (para no V)'],
      [triad(key, 4), triad(key, 5), 'Suspensa (para no V)'],
    ] as const;
    return shuffle(rng, pool).map(([from, to, name]) =>
      choose(
        {
          prompt: `${nameOf(from)} → ${nameOf(to)}`,
          about: `A frase termina assim, em ${keyName(key)}. Que cadência é?`,
          sound: voiced([triad(key, 1), from, to]),
          pace: 1,
          explain: `${name}: ${cadenceText[name]}.`,
          topic: `${nameOf(from)} → ${nameOf(to)}`,
        },
        cadenceNames,
        name,
      ),
    );
  },
  'ouvido-cadencias': (key, rng) =>
    roundOf(rng, cadenceNames).map(name => {
      const chords = triads(key, cadences[name]);
      return choose(
        {
          prompt: 'Que cadência é esta?',
          about: 'Quatro acordes: preste atenção nos dois últimos.',
          sound: voiced(chords),
          pace: 1,
          explain: `${name}: ${chords.map(nameOf).join(' – ')}; ${cadenceText[name]}.`,
          topic: `cadência ${name.split(' ')[0].toLowerCase()} de ouvido`,
        },
        cadenceNames,
        name,
      );
    }),
  emprestados: (key, rng) =>
    roundOf(rng, borrowedDegrees).map((degree): PlayQuestion => {
      const chord = borrowed(key, degree);
      return {
        ...playChord(
          chord,
          `Emprestado do tom menor com a mesma tônica de ${keyName(key)}. Toque o acorde ${qualityName(chord)}`,
        ),
        prompt: degree,
        topic: `${degree} de ${keyName(key)} (${nameOf(chord)})`,
      };
    }),
  'acorde-pivo': (key, rng) =>
    roundOf(rng, [1, -1]).map(steps => {
      const other = inCircle(key, steps);
      const [here, there] = [key, other].map(k => fieldOf(k, triad).map(f => f.chord));
      const same = (a: Chord) => (b: Chord) =>
        a.quality === b.quality && midiOf(closed(a)[0]) % 12 === midiOf(closed(b)[0]) % 12;
      const shared = here.filter(c => there.some(same(c))),
        only = [...here.filter(c => !there.some(same(c))), ...there.filter(c => !here.some(same(c)))];
      const right = pick(rng, shared);
      const [a, b] = [here, there].map(field => numerals[field.findIndex(same(right))]);
      return choose(
        {
          prompt: `${keyName(key)} → ${keyName(other)}`,
          about: 'Qual destes acordes pertence aos dois tons e serve de ponte?',
          explain: `${nameOf(right)} (${joined(right)}) é o ${a} de ${keyName(key)} e o ${b} de ${keyName(other)}.`,
          topic: `ponte para ${keyName(other)}`,
        },
        shuffle(rng, [right, ...shuffle(rng, only).slice(0, 3)]).map(nameOf),
        nameOf(right),
      );
    }),
  'transpor-grau': (key, rng) => {
    const path = pick(rng, [
      [1, 5, 6, 4],
      [1, 6, 4, 5],
      [1, 4, 2, 5],
    ] as Degree[][]);
    return shuffle(rng, [inCircle(key, 1), inCircle(key, -1), inCircle(key, 2), inCircle(key, -3)])
      .slice(0, 2)
      .flatMap(k =>
        path.map((degree): PlayQuestion => {
          const chord = triad(k, degree);
          return {
            ...playChord(chord, `${path.map(d => numerals[d - 1]).join('–')} em ${keyName(k)}`),
            prompt: numeralOf(degree, chord),
            explain: told(chord),
            topic: `${numerals[degree - 1]} de ${keyName(k)} (${nameOf(chord)})`,
          };
        }),
      );
  },
} satisfies Record<string, Recipe>;
