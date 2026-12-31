import { randomFrom } from '../sightreading/generator';
import { keyName, midiOf, pitchName } from '../sightreading/music';
import {
  above,
  closed,
  degrees,
  dominantOf,
  inCircle,
  minorTetrad,
  nameOf,
  numeralOf,
  numerals,
  degreeRoot,
  relativeMinor,
  roleNames,
  roleOf,
  seventhOn,
  spell,
  sharedTension,
  substituteTo,
  tetrad,
  triad,
  type Chord,
  type Degree,
  type Role,
} from './chords';
import { basicDrills } from './drills-basics';
import { circleDrills } from './drills-circle';
import { earDrills } from './drills-ear';
import { jazzDrills } from './drills-jazz';
import {
  byEar,
  choose,
  fieldOf,
  joined,
  melodyFor,
  playChord,
  ROUND,
  roundOf,
  shuffle,
  told,
  type PlayQuestion,
  type Question,
  type Recipe,
} from './kit';
import { pieceOf } from './score';
import { blues, bluesDegrees } from './scores';

const roleText: Record<Role, string> = {
  tonic: 'repouso',
  subdominant: 'movimento',
  dominant: 'tensão',
};

const coreDrills = {
  // 1
  'toque-triades': (key, rng) =>
    roundOf(rng, fieldOf(key, triad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(key)}`),
    ),
  graus: (key, rng) =>
    roundOf(rng, fieldOf(key, triad)).map(({ degree, chord }) =>
      choose(
        {
          prompt: nameOf(chord),
          about: `Em ${keyName(key)}, que grau é este?`,
          explain: `${nameOf(chord)} é o ${numerals[degree - 1]}: ${pitchName(chord.root)} é a ${degree}ª nota da escala.`,
          topic: `${nameOf(chord)} = ${numerals[degree - 1]}`,
        },
        [...numerals],
        numerals[degree - 1],
      ),
    ),
  'ouvido-triades': (key, rng) =>
    byEar(
      key,
      rng,
      ['major', 'minor', 'diminished'],
      'O maior soa aberto; o menor, mais escuro; o diminuto, tenso.',
    ),
  // 2
  'toque-tetrades': (key, rng) =>
    roundOf(rng, fieldOf(key, tetrad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(key)}`),
    ),
  'ouvido-tetrades': (key, rng) =>
    byEar(
      key,
      rng,
      ['maj7', 'dom7', 'min7', 'half'],
      'Primeiro decida se a terça é maior ou menor; depois ouça a sétima.',
    ),
  // 3
  funcoes: (key, rng) =>
    roundOf(rng, fieldOf(key, tetrad)).map(({ degree, chord }) => {
      const role = roleOf(degree);
      return choose(
        {
          prompt: nameOf(chord),
          about: `O que este acorde faz em ${keyName(key)}?`,
          explain: `${nameOf(chord)} é o ${numerals[degree - 1]}: ${roleNames[role].toLowerCase()}, ${roleText[role]}.`,
          topic: `${nameOf(chord)} = ${roleNames[role].toLowerCase()}`,
        },
        Object.values(roleNames),
        roleNames[role],
      );
    }),
  trocas: (key, rng) => {
    const field = fieldOf(key, tetrad);
    return roundOf(rng, field).map(({ degree, chord }): PlayQuestion => {
      const role = roleOf(degree),
        answers = field.filter(f => f.degree !== degree && roleOf(f.degree) === role).map(f => f.chord);
      return {
        kind: 'play',
        prompt: `No lugar de ${nameOf(chord)}`,
        about: `Toque outro acorde de ${keyName(key)} com a mesma função (${roleNames[role].toLowerCase()})`,
        answers,
        explain: `No lugar de ${nameOf(chord)} serve ${answers.map(a => `${nameOf(a)} (${joined(a)})`).join(' ou ')}.`,
        topic: `troca de ${nameOf(chord)}`,
      };
    });
  },
  // 4
  'toque-dois-cinco': (key, rng) => {
    // The key of the page and its two neighbours in the circle of fifths.
    const keys = [key, ...shuffle(rng, [inCircle(key, 1), inCircle(key, -1)])];
    return keys.flatMap(k =>
      ([2, 5, 1] as Degree[]).map((degree): PlayQuestion => {
        const chord = tetrad(k, degree);
        return {
          ...playChord(chord, `II–V–I de ${keyName(k)}`),
          prompt: numeralOf(degree, chord),
          topic: `${numeralOf(degree, chord)} de ${keyName(k)} (${nameOf(chord)})`,
        };
      }),
    );
  },
  // 5
  'nota-acorde': (key, rng) => {
    const field = fieldOf(key, triad).filter(f => f.degree < 7);
    return roundOf(rng, degrees).map((degree): PlayQuestion => {
      const note = degreeRoot(key, degree);
      const answers = field.map(f => f.chord).filter(c => spell(c).includes(pitchName(note)));
      return {
        kind: 'play',
        prompt: pitchName(note),
        about: `A melodia parou nesta nota. Toque uma tríade de ${keyName(key)} que tenha ${pitchName(note)}`,
        answers,
        explain: `Servem ${answers.map(a => `${nameOf(a)} (${joined(a)})`).join(', ')}.`,
        topic: `acordes com ${pitchName(note)}`,
      };
    });
  },
  'qual-acorde': (key, rng) => {
    const options = [triad(key, 1), triad(key, 4), tetrad(key, 5)];
    return roundOf(rng, options).map(chord => {
      const { line, strong } = melodyFor(
        key,
        rng,
        chord,
        options.filter(c => c !== chord),
      );
      const melody = pieceOf(
        { right: [line.map(note => [[note], 'q'])], left: [[[[], 'w']]], chords: [] },
        key,
        'compasso',
        'Compasso de melodia',
      );
      const names = [...new Set(strong.map(pitchName))].join(' e ');
      return choose(
        {
          prompt: 'Que acorde combina?',
          about: 'Olhe as notas dos tempos 1 e 3: são elas que decidem.',
          melody,
          explain: `Nos tempos 1 e 3 estão ${names}, notas de ${nameOf(chord)} (${joined(chord)}).`,
          topic: `melodia sobre ${nameOf(chord)}`,
        },
        options.map(nameOf),
        nameOf(chord),
      );
    });
  },
  // 7
  'mapa-blues': (key, rng) => {
    const bars = blues(key),
      options = [...new Set([1, 4, 5].map(degree => nameOf(seventhOn(key, degree as Degree))))];
    // Every bar, but the ones that decide the form come first.
    const wanted = [...shuffle(rng, [2, 5, 7, 9, 10, 12]), ...shuffle(rng, [1, 3, 4, 6, 8, 11])].slice(
      0,
      ROUND,
    );
    return shuffle(rng, wanted).map(bar => {
      const chord = bars[bar - 1];
      const line = Math.ceil(bar / 4);
      return choose(
        {
          prompt: `Compasso ${bar}`,
          about: `Blues de 12 compassos em ${pitchName(degreeRoot(key, 1))}: que acorde toca aqui?`,
          explain: `${line}ª linha: ${bars
            .slice(line * 4 - 4, line * 4)
            .map(nameOf)
            .join(' | ')}. O compasso ${bar} é o ${numerals[bluesDegrees[bar - 1] - 1]}7.`,
          topic: `compasso ${bar} do blues`,
        },
        options,
        nameOf(chord),
      );
    });
  },
  'toque-dominantes': (key, rng) =>
    roundOf(rng, [1, 4, 5, 2, 6] as Degree[]).map(degree => {
      const chord = seventhOn(key, degree);
      return playChord(chord, `Acorde de sétima sobre ${pitchName(chord.root)}: tríade maior e sétima menor`);
    }),
  // 8
  'toque-menor': (key, rng) =>
    roundOf(rng, fieldOf(key, minorTetrad)).map(({ degree, chord }) =>
      playChord(chord, `${numeralOf(degree, chord)} de ${keyName(relativeMinor(key))}`),
    ),
  'de-quem-e': (key, rng) => {
    const pool = [2, 5, 1].map(degree => tetrad(key, degree as Degree));
    return roundOf(rng, pool).map(chord => {
      const keys = closed(chord, 60);
      const notes = [...keys.slice(1), above(keys[0], [8, 14])];
      return choose(
        {
          prompt: notes.map(pitchName).join(' – '),
          about: 'Posição sem a tônica: terça, quinta, sétima e nona. De qual acorde?',
          sound: [notes.map(midiOf)],
          explain: `A tônica fica no baixo: ${pitchName(chord.root)}. ${notes.map(pitchName).join(' – ')} é ${nameOf(chord)} com nona.`,
          topic: `${nameOf(chord)} sem a tônica`,
        },
        pool.map(nameOf),
        nameOf(chord),
      );
    });
  },
  // 9
  'dominante-de': (key, rng) =>
    roundOf(rng, [2, 3, 4, 5, 6] as Degree[]).map((degree): PlayQuestion => {
      const target = tetrad(key, degree),
        chord = dominantOf(target);
      return {
        kind: 'play',
        prompt: `? → ${nameOf(target)}`,
        about: `Toque o dominante de ${nameOf(target)}: uma quinta acima dele, com sétima menor`,
        answers: [chord],
        explain: `${nameOf(chord)} leva a ${nameOf(target)}. ${told(chord)}`,
        topic: `dominante de ${nameOf(target)}`,
      };
    }),
  'qual-substituto': (key, rng) =>
    roundOf(rng, [1, 2, 4, 5, 6] as Degree[]).map(degree => {
      const target = tetrad(key, degree),
        five = dominantOf(target),
        sub = substituteTo(target);
      // A tone, a fourth and a fifth above it: neighbours that look possible.
      const others = (
        [
          [1, 2],
          [3, 5],
          [4, 7],
        ] as const
      ).map((interval): Chord => ({
        root: above(five.root, interval),
        quality: 'dom7',
      }));
      const options = shuffle(rng, [sub, ...others].map(nameOf));
      return choose(
        {
          prompt: `${nameOf(five)} → ${nameOf(target)}`,
          about: `Que acorde substitui ${nameOf(five)} (SubV7)?`,
          explain: `${nameOf(sub)} fica meio tom acima de ${nameOf(target)} e tem as mesmas duas notas de tensão: ${sharedTension(five, sub)}.`,
          topic: `SubV7 de ${nameOf(five)}`,
        },
        options,
        nameOf(sub),
      );
    }),
} satisfies Record<string, Recipe>;

export const drillRecipes = {
  ...coreDrills,
  ...basicDrills,
  ...circleDrills,
  ...earDrills,
  ...jazzDrills,
} satisfies Record<string, Recipe>;
export type DrillId = keyof typeof drillRecipes;
export const questionsOf = (id: DrillId, key: string, seed: number): Question[] =>
  drillRecipes[id](key, randomFrom(seed));
