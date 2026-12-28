import { keyName, midiOf, pitchName, signatureOf, type Pitch } from '../sightreading/music';
import { signatureLabel } from '../warmups/scales';
import {
  circleKeys,
  degreeRoot,
  inCircle,
  nameOf,
  numeralOf,
  relativeMinor,
  tetrad,
  triad,
  type Chord,
  type Degree,
} from './chords';
import {
  choose,
  joined,
  playChord,
  roundOf,
  shuffle,
  told,
  type PlayQuestion,
  type Recipe,
  type Rng,
} from './kit';

/** Steps from the top of the circle: "3 passos no sentido horário". */
export function placeOf(key: string) {
  const at = circleKeys.indexOf(key as (typeof circleKeys)[number]);
  if (!at) return 'no alto do círculo';
  if (at === 6) return 'embaixo, do lado oposto a Dó';
  const steps = at < 6 ? at : 12 - at;
  return `${steps} ${steps === 1 ? 'passo' : 'passos'} de Dó no sentido ${at < 6 ? 'horário' : 'anti-horário'}`;
}
/** "3♯: Fá♯, Dó♯ e Sol♯". */
export function signatureText(key: string) {
  const count = signatureOf(key);
  if (!count) return 'sem sustenidos nem bemóis';
  const order = accidentals(count > 0 ? 'sharp' : 'flat').slice(0, Math.abs(count));
  return `${signatureLabel(count)} (${new Intl.ListFormat('pt-BR').format(order)})`;
}
const sharps: Pitch[] = [3, 0, 4, 1, 5, 2, 6].map(step => ({ step, alter: 1 }));
const accidentals = (kind: 'sharp' | 'flat') =>
  (kind === 'sharp' ? sharps : sharps.map(p => ({ ...p, alter: -1 })).reverse()).map(pitchName);

const names = circleKeys.map(keyName);
/** Eight keys: the one of the page, its two neighbours and others from around the circle. */
const around = (key: string, rng: Rng) => {
  const near = [0, 1, -1].map(steps => inCircle(key, steps));
  const others = circleKeys.filter(k => !near.includes(k));
  return shuffle(rng, [...near, ...shuffle(rng, others).slice(0, 5)]);
};
/** What changes from a key to its neighbour: one note. */
export const changed = (key: string, steps: 1 | -1) => {
  const next = inCircle(key, steps);
  return [degreeRoot(key, steps === 1 ? 4 : 7), degreeRoot(next, steps === 1 ? 7 : 4)].map(pitchName);
};

export const circleDrills = {
  'ache-no-circulo': (key, rng) =>
    around(key, rng).map(k =>
      choose(
        {
          prompt: keyName(k),
          about:
            'Toque no lugar deste tom. Dó maior fica no alto; no sentido horário, cada passo sobe uma quinta.',
          circle: 'blank',
          explain: `${keyName(k)} fica ${placeOf(k)}.`,
          topic: `lugar de ${keyName(k)}`,
        },
        [...names],
        keyName(k),
      ),
    ),
  'quantos-acidentes': (key, rng) =>
    around(key, rng).map(k => {
      const count = signatureOf(k);
      const options =
        count === 6 ? [-5, 4, 5, 6] : count ? [-count, count - 1, count, count + 1] : [-1, 0, 1, 2];
      return choose(
        {
          prompt: keyName(k),
          about: 'Quantos sustenidos ou bemóis há na armadura?',
          explain: `${keyName(k)}: ${signatureText(k)}.${k === 'F#' ? ' Escrito como Sol♭ maior, teria 6♭.' : ''}`,
          topic: `armadura de ${keyName(k)}`,
        },
        options.sort((a, b) => a - b).map(signatureLabel),
        signatureLabel(count),
      );
    }),
  'que-tom': (key, rng) =>
    around(key, rng).map(k =>
      choose(
        {
          prompt: signatureOf(k) ? signatureLabel(signatureOf(k)) : 'Nenhum acidente',
          about: 'Que tom maior tem esta armadura? Toque nele no círculo.',
          circle: 'names',
          explain: `${signatureText(k)[0].toUpperCase()}${signatureText(k).slice(1)}: ${keyName(k)}, ${placeOf(k)}.`,
          topic: `tom de ${signatureLabel(signatureOf(k))}`,
        },
        [...names],
        keyName(k),
      ),
    ),
  'ordem-acidentes': (_key, rng) =>
    roundOf(
      rng,
      (['sharp', 'flat'] as const).flatMap(kind => [0, 1, 2, 3, 4, 5].map(at => ({ kind, at }))),
    ).map(({ kind, at }) => {
      const order = accidentals(kind),
        name = kind === 'sharp' ? 'sustenido' : 'bemol';
      const others = shuffle(
        rng,
        order.filter((_, i) => i !== at),
      ).slice(0, 3);
      return choose(
        {
          prompt: `${at + 1}º ${name}`,
          about: `Na ordem em que os ${kind === 'sharp' ? 'sustenidos' : 'bemóis'} entram na armadura, qual é?`,
          explain: `A ordem é ${order.join(', ')}. O ${at + 1}º é ${order[at]}.`,
          topic: `${at + 1}º ${name}`,
        },
        order.filter(n => n === order[at] || others.includes(n)),
        order[at],
      );
    }),
  'relativo-maior': (key, rng) =>
    around(key, rng).map(k => {
      const minor = keyName(relativeMinor(k));
      return choose(
        {
          prompt: minor,
          about: 'Toque no tom maior que tem a mesma armadura.',
          circle: 'names',
          explain: `${minor} e ${keyName(k)} são relativos: a tônica do maior fica uma 3ª menor acima. Os dois têm ${signatureText(k)}.`,
          topic: `relativo de ${minor}`,
        },
        [...names],
        keyName(k),
      );
    }),
  'toque-vizinho': (key, rng) =>
    around(key, rng).map((k, i): PlayQuestion => {
      const steps = i % 2 ? -1 : 1,
        chord = triad(inCircle(k, steps), 1);
      return {
        ...playChord(
          chord,
          `Toque o acorde maior que fica ao lado de ${nameOf(triad(k, 1))}, no sentido ${steps === 1 ? 'horário' : 'anti-horário'}`,
        ),
        prompt: `Uma quinta ${steps === 1 ? 'acima' : 'abaixo'} de ${pitchName(degreeRoot(k, 1))}`,
        explain: `É ${nameOf(chord)}: ${joined(chord)}.`,
        topic: `quinta ${steps === 1 ? 'acima' : 'abaixo'} de ${pitchName(degreeRoot(k, 1))}`,
      };
    }),

  'quarto-e-quinto': (key, rng) =>
    around(key, rng).map((k, i) => {
      const five = i % 2 === 0,
        target = inCircle(k, five ? 1 : -1);
      return choose(
        {
          prompt: `${five ? 'V' : 'IV'} de ${keyName(k)}`,
          about: 'Toque no círculo a tônica deste acorde.',
          circle: 'names',
          explain: `O IV fica à esquerda (${pitchName(degreeRoot(k, 4))}) e o V, à direita (${pitchName(degreeRoot(k, 5))}) da tônica.`,
          topic: `${five ? 'V' : 'IV'} de ${keyName(k)}`,
        },
        [...names],
        keyName(target),
      );
    }),
  'tons-vizinhos': (key, rng) =>
    around(key, rng).map((k, i) => {
      const steps = i % 2 ? -1 : 1,
        next = inCircle(k, steps),
        [before, after] = changed(k, steps);
      const others = shuffle(rng, [2, 3, 4, -2, -3, -4]).slice(0, 3);
      return choose(
        {
          prompt: keyName(k),
          about: 'Qual destes tons tem só uma nota diferente deste?',
          explain: `${keyName(next)} é vizinho no círculo: ${before} vira ${after}, e as outras seis teclas são as mesmas.`,
          topic: `vizinhos de ${keyName(k)}`,
        },
        shuffle(rng, [next, ...others.map(o => inCircle(k, o))]).map(keyName),
        keyName(next),
      );
    }),
  'ciclo-acordes': key =>
    ([1, 4, 7, 3, 6, 2, 5, 1] as Degree[]).map((degree, i): PlayQuestion => {
      const chord = tetrad(key, degree);
      return {
        ...playChord(
          chord,
          i
            ? `${keyName(key)}: cada baixo desce uma quinta dentro da escala`
            : `${keyName(key)}: comece pela tônica`,
        ),
        prompt: numeralOf(degree, chord),
        topic: `${numeralOf(degree, chord)} de ${keyName(key)} (${nameOf(chord)})`,
      };
    }),
  'sete-em-quintas': key =>
    [8, 7, 6, 5, 4, 3, 2, 1].map((steps): PlayQuestion => {
      const on = (at: number): Chord => ({ root: degreeRoot(inCircle(key, at), 1), quality: 'dom7' });
      const chord = on(steps);
      return {
        kind: 'play',
        prompt: `${nameOf(on(steps + 1))} → ?`,
        about: 'Toque o próximo acorde de sétima, um passo no sentido anti-horário',
        answers: [chord],
        explain: told(chord),
        topic: `${nameOf(on(steps + 1))} → ${nameOf(chord)}`,
      };
    }),
} satisfies Record<string, Recipe>;

/** The scale of a key, up to the octave, for the circle to play. */
export const scaleSound = (key: string) => {
  const low = midiOf(degreeRoot(key, 1));
  const tonic = 60 + (((low % 12) + 12) % 12);
  return [0, 2, 4, 5, 7, 9, 11, 12].map(n => [tonic + n]);
};
