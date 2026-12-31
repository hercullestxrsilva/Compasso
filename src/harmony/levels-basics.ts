import { keyName, pitchName, type Pitch } from '../sightreading/music';
import { above, closed, degreeRoot, near, relativeMinor, triad, type Quality } from './chords';
import { scaleLabel } from './drills-basics';
import { noteOf, three, type ChordCard, type Level, type NotesCard } from './level';
import {
  formulaText,
  intervals,
  intervalOf,
  modeColour,
  modes,
  scaleForms,
  scaleOn,
  type ScaleForm,
} from './theory';

/** Fundamentos: intervals, scales and modes, and the kinds of triads. */
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const scaleCard = (root: Pitch, form: ScaleForm, label: string = scaleForms[form][0]): NotesCard => {
  const notes = scaleOn(root, form, 62);
  return {
    label,
    name: pitchName(root),
    about: `${scaleLabel(root, form)}, ${formulaText(scaleForms[form][1])}`,
    notes,
    line: true,
  };
};

export const basicLevels: readonly Level[] = [
  {
    id: 'intervalos',
    track: 'fundamentos',
    title: 'Notas e intervalos',
    goal: 'A distância entre duas notas, que é a medida de tudo o que vem depois.',
    ideas: key => [
      [
        'Semitom e tom',
        'De uma tecla para a vizinha, branca ou preta, há um semitom. Dois semitons fazem um tom.',
      ],
      [
        'O número',
        `Conte os nomes das notas, incluindo as duas pontas: de ${noteOf(key, 1)} a ${noteOf(key, 5)} são cinco nomes, então é uma quinta.`,
      ],
      [
        'O tipo',
        `Os semitons dizem o resto. A terça maior tem 4 (${noteOf(key, 1)}–${noteOf(key, 3)}); a menor tem 3 (${noteOf(key, 2)}–${noteOf(key, 4)}). A quarta justa tem 5 e a quinta justa, 7.`,
      ],
      [
        'O nome importa',
        'O mesmo som pode ter dois nomes: Fá♯ e Sol♭ são a mesma tecla. A escrita segue a contagem de letras, e é por isso que cada acorde tem a sua grafia.',
      ],
    ],
    board: key => {
      const root = near(degreeRoot(key, 1), 62);
      return [
        {
          title: `A partir de ${noteOf(key, 1)}`,
          grid: true,
          cards: intervals.map(([name, degree]): NotesCard => {
            const [steps, semitones] = intervalOf(degree),
              high = above(root, [steps, semitones]);
            return {
              label: `${semitones}`,
              name: name.replace(' (4ª aumentada)', ''),
              about: `${semitones} ${semitones === 1 ? 'semitom' : 'semitons'}`,
              notes: [root, high],
            };
          }),
        },
      ];
    },
    exercises: [
      {
        id: 'intervalos-tonica',
        kind: 'score',
        title: 'Da tônica a cada grau',
        how: 'Diga o nome do intervalo antes de tocar a segunda nota: segunda, terça, quarta…',
      },
      {
        id: 'que-intervalo',
        kind: 'choose',
        title: 'Que intervalo é?',
        how: 'Conte as letras para achar o número e os semitons para achar o tipo.',
      },
      {
        id: 'toque-intervalo',
        kind: 'play',
        title: 'Monte o intervalo',
        how: 'Toque a nota pedida e depois a outra ponta do intervalo, em qualquer oitava.',
      },
      {
        id: 'ouvido-intervalos',
        kind: 'listen',
        title: 'De ouvido: que intervalo?',
        how: 'Seis intervalos para reconhecer pelo som, de uma segunda até a oitava.',
      },
    ],
  },
  {
    id: 'escalas',
    track: 'fundamentos',
    title: 'Escalas e modos',
    goal: 'Maior, menores, pentatônicas, blues e os sete modos, por fórmula e de ouvido.',
    ideas: key => {
      const minor = keyName(relativeMinor(key));
      return [
        [
          'Uma fórmula, doze tons',
          `A escala maior é tom, tom, semitom, tom, tom, tom, semitom. As outras se comparam com ela: ♭3 quer dizer a terça um semitom mais baixa.`,
        ],
        [
          'Três menores',
          `${capital(minor)} natural usa as notas de ${keyName(key)}. A harmônica sobe o 7º grau, e a melódica sobe o 6º e o 7º.`,
        ],
        [
          'Cinco notas',
          'A pentatônica maior tira o 4º e o 7º graus e fica sem semitons: é difícil soar errado com ela. A de blues é a menor com uma nota de passagem, a ♯4.',
        ],
        [
          'Modos',
          `Toque as notas de ${keyName(key)} começando em outra delas. De ${noteOf(key, 2)} a ${noteOf(key, 2)} é ${noteOf(key, 2)} dórico; de ${noteOf(key, 5)} a ${noteOf(key, 5)}, ${noteOf(key, 5)} mixolídio.`,
        ],
        [
          'Já no Aquecimento',
          'As escalas maiores e menores com dedilhado e metrônomo ficam em Aquecimento. Aqui, o assunto é reconhecer e montar.',
        ],
      ];
    },
    board: key => {
      const [one, six] = [degreeRoot(key, 1), degreeRoot(key, 6)];
      return [
        {
          title: 'Escalas',
          grid: true,
          cards: [
            ...(['major', 'major-five'] as const).map(form => scaleCard(one, form)),
            ...(['natural', 'harmonic', 'melodic', 'minor-five', 'blues'] as const).map(form =>
              scaleCard(six, form),
            ),
          ],
        },
        {
          title: `Os modos de ${keyName(key)}`,
          grid: true,
          cards: modes.map((mode, i) => {
            const card = scaleCard(degreeRoot(key, i + 1), mode);
            return { ...card, about: `${scaleForms[mode][0]}, ${modeColour[mode]}` };
          }),
        },
      ];
    },
    exercises: [
      {
        id: 'pentatonicas',
        kind: 'score',
        title: 'Pentatônicas sobre os acordes',
        how: 'A mesma forma sobre três acordes do tom. Depois de aprender, mude a ordem das notas.',
      },
      {
        id: 'modos-acordes',
        kind: 'score',
        title: 'Cada modo no seu acorde',
        how: 'As notas não mudam, só o começo e o acorde de baixo. Ouça como isso troca a cor.',
      },
      {
        id: 'toque-escala',
        kind: 'play',
        title: 'Monte a escala',
        how: 'Toque nota por nota, subindo, a partir da fórmula.',
      },
      {
        id: 'que-modo',
        kind: 'choose',
        title: 'Que modo é?',
        how: 'O app diz a escala maior e a nota de partida; você diz o nome do modo.',
      },
      {
        id: 'ouvido-escalas',
        kind: 'listen',
        title: 'De ouvido: que escala?',
        how: 'Maior, menor natural, menor harmônica, pentatônica ou blues.',
      },
      {
        id: 'ouvido-modos',
        kind: 'listen',
        title: 'De ouvido: que modo?',
        how: 'Dois modos menores (dórico e frígio) e dois maiores (lídio e mixolídio).',
      },
    ],
  },
  {
    id: 'triades',
    track: 'fundamentos',
    title: 'Tríades e inversões',
    goal: 'Os tipos de acorde de três notas, montados por fórmula sobre qualquer nota.',
    ideas: key => {
      const chord = triad(key, 1),
        [root, third, fifth] = closed(chord).map(pitchName);
      return [
        [
          'Quatro tríades',
          'Maior é 1–3–5; menor, 1–♭3–5; diminuta, 1–♭3–♭5; aumentada, 1–3–♯5. Uma nota muda de cada vez.',
        ],
        [
          'Suspensas',
          'No sus4 a quarta ocupa o lugar da terça; no sus2, a segunda. Sem a terça, o acorde não é maior nem menor.',
        ],
        [
          'Inversões',
          `${three(key, 1)} tem ${root}, ${third} e ${fifth}. Com ${third} no baixo é a 1ª inversão; com ${fifth}, a 2ª. A cifra mostra o baixo depois da barra.`,
        ],
        [
          'Para que servem',
          'Trocar de inversão deixa a mão quase parada entre um acorde e outro, e desenha uma linha no baixo.',
        ],
      ];
    },
    board: key => {
      const kinds: [Quality, string][] = [
        ['major', '1 3 5'],
        ['minor', '1 ♭3 5'],
        ['diminished', '1 ♭3 ♭5'],
        ['augmented', '1 3 ♯5'],
        ['sus4', '1 4 5'],
        ['sus2', '1 2 5'],
      ];
      return [
        {
          title: `Seis acordes sobre ${noteOf(key, 1)}`,
          cards: kinds.map(([quality, label]): ChordCard => {
            const chord = { root: degreeRoot(key, 1), quality };
            return { label, chord, notes: closed(chord) };
          }),
        },
      ];
    },
    exercises: [
      {
        id: 'seis-triades',
        kind: 'score',
        title: 'Uma nota de cada vez',
        how: 'A tônica fica e as outras se movem meio tom ou um tom. Ouça o que cada passo muda.',
      },
      {
        id: 'monte-acorde',
        kind: 'play',
        title: 'Monte pela fórmula',
        how: 'O app dá a cifra e a fórmula; toque as três notas em qualquer ordem.',
      },
      {
        id: 'que-inversao',
        kind: 'choose',
        title: 'Que inversão é?',
        how: 'Reorganize as notas em terças para achar a fundamental e veja quem está no baixo.',
      },
      {
        id: 'ouvido-tipos',
        kind: 'listen',
        title: 'De ouvido: aumentado e suspenso',
        how: 'Maior e menor, agora misturados com o aumentado e o sus4.',
      },
    ],
  },
];
