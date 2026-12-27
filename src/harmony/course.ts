import { keyName, pitchName, type Pitch } from '../sightreading/music';
import type { Book } from '../sightreading/book';
import type { PieceProgress } from '../sightreading/model';
import { SURE } from '../sightreading/model';
import {
  closed,
  degreeRoot,
  degrees,
  dominantOf,
  harmonyKeys,
  minorTetrad,
  nameOf,
  numeralOf,
  numerals,
  relativeMinor,
  roleNames,
  roleOf,
  seventhOn,
  sharedTension,
  substituteTo,
  tetrad,
  triad,
  type Chord,
  type Degree,
  type Role,
} from './chords';
import type { DrillId } from './drills';
import { pieceOf } from './score';
import { blues, minorHand, minorTwoFive, scoreRecipes, type ScoreId } from './scores';
import { bass, guides, lead, RIGHT, rootless, upper } from './voicings';

/** Harmonia: nine levels, each one with a few ideas, chords to see and hear, and exercises. */
export const HARMONY_BOOK = 'harmonia';

export type ExerciseId = ScoreId | DrillId;
interface Common {
  title: string;
  /** What to do, in a sentence or two. */
  how: string;
}
export interface ScoreExercise extends Common {
  id: ScoreId;
  kind: 'score';
}
export interface DrillExercise extends Common {
  id: DrillId;
  /** play: chords on the keyboard. choose: one of the options. listen: the same, by ear. */
  kind: 'play' | 'choose' | 'listen';
}
export type Exercise = ScoreExercise | DrillExercise;

/** A chord of the board: where it is on the keyboard and what it does. */
export interface Card {
  /** "IIm7", or the bar of a blues. */
  label: string;
  chord: Chord;
  notes: Pitch[];
  role?: Role;
}
export interface Group {
  title?: string;
  /** Four cards a line, as the bars of a blues. */
  grid?: boolean;
  cards: Card[];
}
export interface Level {
  title: string;
  goal: string;
  /** What to know, in the chosen key: a name and one or two sentences. */
  ideas: (key: string) => readonly (readonly [name: string, text: string])[];
  board: (key: string) => Group[];
  exercises: readonly Exercise[];
}

const letterNames = 'C é Dó, D Ré, E Mi, F Fá, G Sol, A Lá e B Si';
const three = (key: string, degree: Degree) => nameOf(triad(key, degree));
const four = (key: string, degree: Degree) => nameOf(tetrad(key, degree));
const noteOf = (key: string, degree: Degree) => pitchName(degreeRoot(key, degree));

const fieldCard =
  (key: string, chordOn: (key: string, degree: Degree) => Chord) =>
  (degree: Degree): Card => {
    const chord = chordOn(key, degree);
    return { label: numeralOf(degree, chord), chord, notes: closed(chord), role: roleOf(degree) };
  };
const twoFive: Degree[] = [2, 5, 1];
const twoFiveRoles: Role[] = ['subdominant', 'dominant', 'tonic'];
/** The three chords of a II–V–I with the hands placed: the bass, and the other notes over it. */
const placed = (chords: Chord[], hands: Pitch[][], labels: string[]): Card[] =>
  chords.map((chord, i) => ({
    label: labels[i],
    chord,
    notes: [bass(chord), ...hands[i]],
    role: twoFiveRoles[i],
  }));
const twoFiveCards = (key: string, tonesOf: Parameters<typeof lead>[1], first: number) => {
  const chords = twoFive.map(degree => tetrad(key, degree));
  return placed(
    chords,
    lead(chords, tonesOf, RIGHT, first),
    twoFive.map((degree, i) => numeralOf(degree, chords[i])),
  );
};

export const levels: readonly Level[] = [
  {
    title: 'Campo harmônico',
    goal: 'Os sete acordes que nascem de uma escala, e como achá-los em qualquer tom.',
    ideas: key => [
      [
        'O que é',
        `Sobre cada nota da escala de ${keyName(key)}, empilhe mais duas, pulando uma nota de cada vez. Saem sete acordes, e muitas músicas em ${keyName(key)} usam só eles.`,
      ],
      [
        'A ordem não muda',
        'I, IV e V são maiores; II, III e VI são menores; o VII é diminuto. Em outro tom mudam os nomes, mas não o desenho.',
      ],
      ['A cifra', `A letra diz a nota: ${letterNames}. Sozinha, o acorde é maior; com “m”, é menor.`],
      [
        'Como estudar',
        'Toque cada acorde e diga o nome dele em voz alta. Quando sair sem pensar, mude de tom.',
      ],
    ],
    board: key => [{ cards: degrees.map(fieldCard(key, triad)) }],
    exercises: [
      {
        id: 'campo-triades',
        kind: 'score',
        title: 'Subir e descer o campo',
        how: 'A direita toca o acorde e a esquerda, a tônica dele. Diga cada cifra em voz alta.',
      },
      {
        id: 'nota-por-nota',
        kind: 'score',
        title: 'Nota por nota',
        how: 'O mesmo caminho, com o acorde aberto em colcheias: tônica, terça, quinta, terça.',
      },
      {
        id: 'inversoes',
        kind: 'score',
        title: 'Inversões',
        how: 'O mesmo acorde em três posições: a nota de baixo passa para cima, e o nome continua igual.',
      },
      {
        id: 'toque-triades',
        kind: 'play',
        title: 'Da cifra ao teclado',
        how: 'Leia a cifra e toque o acorde, em qualquer oitava e em qualquer inversão.',
      },
      {
        id: 'graus',
        kind: 'choose',
        title: 'Que grau é?',
        how: 'Diga o número de cada acorde dentro do tom.',
      },
      {
        id: 'ouvido-triades',
        kind: 'listen',
        title: 'De ouvido: maior ou menor',
        how: 'Ouça o acorde e diga se ele é maior, menor ou diminuto.',
      },
    ],
  },
  {
    title: 'Acordes com sétima',
    goal: 'A quarta nota do acorde, que dá a cor do jazz e da bossa nova.',
    ideas: key => {
      const major = tetrad(key, 1),
        dominant = seventhOn(key, 1);
      return [
        [
          'Mais uma nota',
          `Continue a pilha por mais um passo e o acorde ganha a sétima: ${three(key, 1)} vira ${four(key, 1)}, ${three(key, 2)} vira ${four(key, 2)}.`,
        ],
        [
          'Quatro tipos',
          '7M no I e no IV: maior e macio. m7 no II, III e VI: menor e calmo. 7 no V: tenso, pede para resolver. m7(♭5) no VII: o meio-diminuto, que alguns livros escrevem com ø.',
        ],
        [
          '7 não é 7M',
          `${nameOf(dominant)} tem ${pitchName(closed(dominant)[3])}, a sétima menor. ${nameOf(major)} tem ${pitchName(closed(major)[3])}, a sétima maior, meio tom abaixo da tônica.`,
        ],
        [
          'Divida entre as mãos',
          'Quatro notas juntas no grave embolam. Com tônica e sétima na esquerda e terça e quinta na direita, o som abre.',
        ],
      ];
    },
    board: key => [{ cards: degrees.map(fieldCard(key, tetrad)) }],
    exercises: [
      {
        id: 'campo-tetrades',
        kind: 'score',
        title: 'O campo a duas mãos',
        how: 'Esquerda: tônica e sétima. Direita: terça e quinta. As mãos andam juntas pela escala.',
      },
      {
        id: 'mao-aberta',
        kind: 'score',
        title: 'Som mais aberto',
        how: 'Esquerda: tônica e quinta. Direita: terça e sétima, as notas que dão cor ao acorde.',
      },
      {
        id: 'arpejo-setimas',
        kind: 'score',
        title: 'Arpejo de quatro notas',
        how: 'Suba e desça cada acorde na direita. Ouça a sétima chegar logo antes da oitava.',
      },
      {
        id: 'toque-tetrades',
        kind: 'play',
        title: 'Da cifra ao teclado',
        how: 'Leia a cifra e toque as quatro notas, em qualquer ordem.',
      },
      {
        id: 'ouvido-tetrades',
        kind: 'listen',
        title: 'De ouvido: que sétima?',
        how: 'Ouça e escolha entre os quatro tipos de acorde do campo harmônico.',
      },
    ],
  },
  {
    title: 'Funções e progressões',
    goal: 'O que cada acorde faz na música, e as sequências mais usadas.',
    ideas: key => [
      [
        'Três papéis',
        'A tônica é repouso (I, III e VI). A subdominante põe a música em movimento (II e IV). A dominante é tensão e pede a volta para casa (V e VII).',
      ],
      [
        'Quem troca com quem',
        `Acordes da mesma função têm quase as mesmas notas, e um pode entrar no lugar do outro: ${three(key, 6)} no lugar de ${three(key, 1)}, ${three(key, 2)} no lugar de ${three(key, 4)}.`,
      ],
      [
        'Decore os números',
        'I–IV–V, I–V–VI–IV, I–VI–II–V e II–V–I aparecem em músicas de todos os estilos. Pelos graus, a mesma sequência serve em qualquer tom.',
      ],
      [
        'Mexa pouco a mão',
        'De um acorde para o outro, segure as notas em comum e leve as outras para a tecla mais próxima.',
      ],
    ],
    board: key =>
      (Object.keys(roleNames) as Role[]).map(role => ({
        title: roleNames[role],
        cards: degrees.filter(degree => roleOf(degree) === role).map(fieldCard(key, tetrad)),
      })),
    exercises: [
      {
        id: 'um-quatro-cinco',
        kind: 'score',
        title: 'I–IV–V–I',
        how: 'Repare na mão direita: de um acorde para o outro, ela procura a posição mais próxima.',
      },
      {
        id: 'quatro-acordes',
        kind: 'score',
        title: 'I–V–VI–IV',
        how: 'A sequência de muitas canções pop. Quatro toques iguais por compasso, sem parar na troca.',
      },
      {
        id: 'volta-completa',
        kind: 'score',
        title: 'I–VI–II–V',
        how: 'O “turnaround” do jazz, com sétimas: a esquerda toca a tônica e a direita, o resto do acorde.',
      },
      {
        id: 'funcoes',
        kind: 'choose',
        title: 'Que função é?',
        how: 'Tônica, subdominante ou dominante: diga o papel de cada acorde.',
      },
      {
        id: 'trocas',
        kind: 'play',
        title: 'Troque o acorde',
        how: 'Toque outro acorde do tom com a mesma função. Pode haver mais de uma resposta.',
      },
    ],
  },
  {
    title: 'II–V–I',
    goal: 'A frase mais comum do jazz, com poucas notas e a mão quase parada.',
    ideas: key => {
      const [two, five] = [tetrad(key, 2), tetrad(key, 5)];
      const seventh = closed(two)[3],
        third = closed(five)[1];
      return [
        [
          'Movimento, tensão, repouso',
          `${four(key, 2)} – ${four(key, 5)} – ${four(key, 1)}. Está em boa parte dos standards de jazz e na bossa nova; aprenda a reconhecê-la nas cifras.`,
        ],
        [
          'Notas-guia',
          `A terça e a sétima dizem qual é o acorde. De ${four(key, 2)} para ${four(key, 5)} só uma delas se mexe: ${pitchName(seventh)} desce meio tom para ${pitchName(third)}.`,
        ],
        [
          'Conchas (shells)',
          'Na esquerda bastam duas notas: tônica e sétima, ou tônica e terça. Alterne as duas formas e a mão quase não sai do lugar.',
        ],
        [
          'A quinta pode sair',
          'A quinta justa muda pouco o som. É a primeira nota que se deixa de fora quando faltam dedos.',
        ],
      ];
    },
    board: key => [
      { title: 'Notas-guia, começando pela terça', cards: twoFiveCards(key, guides, 0) },
      { title: 'Notas-guia, começando pela sétima', cards: twoFiveCards(key, guides, 1) },
    ],
    exercises: [
      {
        id: 'notas-guia',
        kind: 'score',
        title: 'Notas-guia',
        how: 'Direita: só terça e sétima. A segunda metade repete a sequência em outra posição.',
      },
      {
        id: 'conchas',
        kind: 'score',
        title: 'Conchas na esquerda',
        how: 'A esquerda toca duas notas por acorde; a direita passeia pelas notas dele.',
      },
      {
        id: 'acorde-cheio',
        kind: 'score',
        title: 'Acorde completo',
        how: 'Direita com terça, quinta e sétima, em dois ataques: no tempo 1 e no “e” do 2.',
      },
      {
        id: 'tres-tons',
        kind: 'score',
        title: 'Por três tons',
        how: 'O mesmo II–V–I desce um tom de cada vez e volta para casa. Aqui os acidentes mandam.',
      },
      {
        id: 'toque-dois-cinco',
        kind: 'play',
        title: 'Só pelos graus',
        how: 'Sem cifra: o app diz o grau e o tom, e você toca o acorde.',
      },
    ],
  },
  {
    title: 'Que acorde tocar',
    goal: 'Como achar os acordes de uma melodia que você já sabe tocar.',
    ideas: key => [
      [
        '1. Ache o tom',
        'Olhe a armadura e a última nota do baixo ou da melodia: na maioria das músicas ela é a tônica.',
      ],
      [
        '2. Comece com três',
        `I, IV e V7 (${three(key, 1)}, ${three(key, 4)} e ${four(key, 5)}) têm juntos todas as notas da escala. Tente primeiro só com eles.`,
      ],
      [
        '3. Ouça os tempos fortes',
        'A nota do tempo 1, e a do 3, deve fazer parte do acorde. As que passam entre elas não precisam.',
      ],
      [
        '4. Trabalhe de trás para a frente',
        `O último acorde costuma ser o I, com o V7 antes dele: ${four(key, 5)} – ${three(key, 1)}.`,
      ],
      [
        '5. Só então enfeite',
        `Troque acordes pelos da mesma função e ponha ${four(key, 2)} antes de ${four(key, 5)}. Compare as duas versões de “Brilha, brilha, estrelinha”.`,
      ],
    ],
    board: key => [
      {
        title: 'Primeiro, estes três',
        cards: [fieldCard(key, triad)(1), fieldCard(key, triad)(4), fieldCard(key, tetrad)(5)],
      },
      { title: 'Depois, para variar', cards: ([6, 3, 2] as Degree[]).map(fieldCard(key, triad)) },
    ],
    exercises: [
      {
        id: 'nota-acorde',
        kind: 'play',
        title: 'A nota pede um acorde',
        how: 'O app mostra uma nota da melodia; toque um acorde do tom que tenha essa nota.',
      },
      {
        id: 'qual-acorde',
        kind: 'choose',
        title: 'Escolha o acorde do compasso',
        how: 'Leia o compasso, veja as notas dos tempos 1 e 3 e escolha entre I, IV e V7.',
      },
      {
        id: 'alegria',
        kind: 'score',
        title: 'Ode à Alegria com I e V',
        how: 'Tema de Beethoven com só dois acordes. Antes de tocar, veja por que cada um está ali.',
      },
      {
        id: 'estrelinha',
        kind: 'score',
        title: 'Brilha, brilha com I, IV e V7',
        how: 'Melodia tradicional francesa. Os acordes mudam junto com as notas dos tempos 1 e 3.',
      },
      {
        id: 'estrelinha-jazz',
        kind: 'score',
        title: 'Brilha, brilha em versão jazz',
        how: 'A mesma melodia com acordes de sétima, trocas de função e II–V–I no fim das frases.',
      },
      {
        id: 'santos',
        kind: 'score',
        title: 'When the Saints',
        how: 'Canto tradicional ligado a Nova Orleans, com baixo e acorde na esquerda. O I7 no compasso 11 leva ao IV.',
      },
    ],
  },
  {
    title: 'Acompanhamentos',
    goal: 'Seis jeitos de acompanhar a mesma sequência de acordes.',
    ideas: () => [
      [
        'Baixo e recheio',
        'Todo acompanhamento divide duas tarefas: o baixo diz a tônica e o acorde preenche o meio. O que muda de um para o outro é o ritmo.',
      ],
      [
        'Escolha pelo clima',
        'Bloco para marcar o pulso; arpejo para baladas; baixo–acorde–acorde para valsas; stride para o jazz antigo.',
      ],
      [
        'Deixe a melodia em cima',
        'Com canto ou melodia, toque o acorde abaixo dela e mais fraco. No grave, prefira só tônica e quinta.',
      ],
      [
        'Não pare na troca',
        'Vá até o fim sem parar, mesmo muito devagar. O acorde que atrasa mostra o que estudar.',
      ],
    ],
    board: key => [
      { title: 'A sequência dos exercícios', cards: ([1, 6, 4, 5] as Degree[]).map(fieldCard(key, triad)) },
    ],
    exercises: [
      {
        id: 'bloco',
        kind: 'score',
        title: 'Bloco',
        how: 'Direita: o acorde em todos os tempos. Esquerda: tônica e quinta.',
      },
      {
        id: 'balada',
        kind: 'score',
        title: 'Balada',
        how: 'A esquerda abre tônica, quinta e oitava; a direita segura o acorde.',
      },
      {
        id: 'arpejo',
        kind: 'score',
        title: 'Arpejo aberto',
        how: 'A esquerda sobe até a décima e volta. Gire o punho em vez de esticar a mão.',
      },
      {
        id: 'alberti',
        kind: 'score',
        title: 'Baixo de Alberti',
        how: 'Grave, agudo, meio, agudo: o acompanhamento de muitas sonatas clássicas.',
      },
      {
        id: 'valsa',
        kind: 'score',
        title: 'Valsa',
        how: 'Baixo no tempo 1, acorde leve no 2 e no 3. O salto é da esquerda: olhe para ela.',
      },
      {
        id: 'stride',
        kind: 'score',
        title: 'Stride',
        how: 'Baixo nos tempos 1 e 3, acorde no 2 e no 4. É o piano do ragtime e do jazz dos anos 1920.',
      },
      {
        id: 'alegria-alberti',
        kind: 'score',
        title: 'Ode à Alegria com Alberti',
        how: 'Melodia de um lado e acompanhamento do outro. Estude cada mão antes de juntar.',
      },
    ],
  },
  {
    title: 'Blues e ritmo de jazz',
    goal: 'Os doze compassos do blues e o jeito de acompanhar com poucas notas.',
    ideas: key => [
      [
        'Doze compassos',
        `Três linhas de quatro. A 1ª fica em ${nameOf(seventhOn(key, 1))}, com uma visita a ${nameOf(seventhOn(key, 4))}; a 2ª começa em ${nameOf(seventhOn(key, 4))}; a 3ª, em ${nameOf(seventhOn(key, 5))}. O último acorde prepara a volta ao começo.`,
      ],
      [
        'Todos com sétima menor',
        'No blues, até o I é um acorde de 7. Ele não pede resolução: é a cor do estilo.',
      ],
      [
        'Charleston',
        'Um ataque no tempo 1 e outro no “e” do 2, depois silêncio. É o primeiro ritmo que se aprende para acompanhar jazz.',
      ],
      [
        'Suingue',
        'No jazz, a segunda colcheia de cada tempo chega um pouco mais tarde. O app confere as colcheias iguais: use o balanço quando tocar sem metrônomo.',
      ],
    ],
    board: key => [
      {
        title: 'Os doze compassos',
        grid: true,
        cards: blues(key).map((chord, i) => ({ label: `${i + 1}`, chord, notes: closed(chord) })),
      },
    ],
    exercises: [
      {
        id: 'blues-base',
        kind: 'score',
        title: 'Blues com duas notas',
        how: 'Direita: terça e sétima. Entre os acordes, cada dedo anda meio tom.',
      },
      {
        id: 'charleston',
        kind: 'score',
        title: 'Charleston',
        how: 'Conte “um, dois-e” e pare: o silêncio do resto do compasso também faz parte.',
      },
      {
        id: 'escala-blues',
        kind: 'score',
        title: 'Escala de blues',
        how: 'A mesma escala serve para os três acordes. Depois de aprender, invente frases com ela.',
      },
      {
        id: 'blues-jazz',
        kind: 'score',
        title: 'Blues com acordes de jazz',
        how: 'A forma é a mesma, com um diminuto de passagem e II–V nas últimas linhas.',
      },
      {
        id: 'toque-dominantes',
        kind: 'play',
        title: 'Acordes de sétima',
        how: 'Tríade maior com sétima menor: monte o acorde a partir da cifra.',
      },
      {
        id: 'mapa-blues',
        kind: 'choose',
        title: 'Mapa do blues',
        how: 'O app diz o compasso e você diz o acorde. Saber a forma de cor é o que deixa improvisar.',
      },
    ],
  },
  {
    title: 'Sem a tônica e tom menor',
    goal: 'As posições de mão mais usadas no jazz, e o II–V–I dos tons menores.',
    ideas: key => {
      const minor = keyName(relativeMinor(key)),
        [two, five, one] = minorTwoFive(key);
      return [
        [
          'Por que tirar a tônica',
          'O baixo já a toca. A outra mão fica livre para terça, quinta, sétima e nona: um som cheio com quatro notas.',
        ],
        [
          'Forma A e forma B',
          'A forma A começa pela terça; a B, pela sétima. Se o II está em A, o V cai em B e o I volta para A: quase não há salto.',
        ],
        [
          'O tom relativo',
          `${minor[0].toUpperCase()}${minor.slice(1)} tem a armadura de ${keyName(key)}. Os acordes são quase os mesmos, contados a partir do VI; mudam o V, que vira ${nameOf(minorTetrad(key, 5))}, e o VII, ${nameOf(minorTetrad(key, 7))}.`,
        ],
        [
          'II–V–I menor',
          `${nameOf(two)} – ${nameOf(five)} – ${nameOf(one)}. A nona menor do V7 escurece a tensão, e a sexta dá um repouso com cor.`,
        ],
      ];
    },
    board: key => {
      const minor = minorTwoFive(key);
      return [
        { title: 'Forma A', cards: twoFiveCards(key, rootless, 0) },
        { title: 'Forma B', cards: twoFiveCards(key, rootless, 2) },
        {
          title: `II–V–I de ${keyName(relativeMinor(key))}`,
          cards: placed(
            minor,
            lead(minor, minorHand, RIGHT),
            minor.map((chord, i) => numeralOf(twoFive[i], chord)),
          ),
        },
      ];
    },
    exercises: [
      {
        id: 'sem-tonica-a',
        kind: 'score',
        title: 'Começando na forma A',
        how: 'Primeiro acordes longos; na repetição, o ritmo de Charleston.',
      },
      {
        id: 'sem-tonica-b',
        kind: 'score',
        title: 'Começando na forma B',
        how: 'As mesmas notas em outra ordem, com a sétima embaixo.',
      },
      {
        id: 'duas-maos',
        kind: 'score',
        title: 'Aberto nas duas mãos',
        how: 'Para tocar com baixista: a esquerda tem terça e sétima; a direita, quinta e nona.',
      },
      {
        id: 'de-quem-e',
        kind: 'choose',
        title: 'De quem é esta posição?',
        how: 'Quatro notas sem a tônica: diga de que acorde elas são.',
      },
      {
        id: 'campo-menor',
        kind: 'score',
        title: 'Campo do tom menor',
        how: 'Os sete acordes do tom relativo, com tônica e sétima na esquerda.',
      },
      {
        id: 'dois-cinco-menor',
        kind: 'score',
        title: 'II–V–I menor',
        how: 'As vozes da direita andam por graus vizinhos. Ouça a nona menor resolver.',
      },
      {
        id: 'toque-menor',
        kind: 'play',
        title: 'Acordes do tom menor',
        how: 'Leia a cifra e toque o acorde, em qualquer inversão.',
      },
    ],
  },
  {
    title: 'Cores do jazz',
    goal: 'Dominantes emprestados, substituições, baixo caminhante e bossa nova.',
    ideas: key => {
      const [one, two, five] = ([1, 2, 5] as Degree[]).map(degree => tetrad(key, degree)),
        secondary = dominantOf(two),
        sub = substituteTo(one);
      return [
        [
          'Dominante secundário',
          `Qualquer acorde do campo, menos o VII, pode ter o próprio V7. Antes de ${nameOf(two)}, toque ${nameOf(secondary)}: ${pitchName(closed(secondary)[1])} é de fora do tom e puxa para ${pitchName(closed(two)[0])}.`,
        ],
        [
          'Substituto (SubV7)',
          `${nameOf(sub)} entra no lugar de ${nameOf(five)} porque os dois têm ${sharedTension(five, sub)}. O baixo desce de meio em meio tom até ${noteOf(key, 1)}.`,
        ],
        [
          'Baixo caminhante',
          'Uma nota por tempo: tônica, terça, quinta e, no tempo 4, uma tecla vizinha da próxima tônica.',
        ],
        [
          'Bossa nova',
          'O baixo vai e volta entre tônica e quinta, regular como um surdo. Os acordes caem no ritmo da clave, curtos e leves.',
        ],
      ];
    },
    board: key => {
      const [one, two, five] = ([1, 2, 5] as Degree[]).map(degree => tetrad(key, degree));
      const target = (degree: Degree): Card[] => {
        const chord = tetrad(key, degree),
          leading = dominantOf(chord);
        return [
          {
            label: `V7 do ${numerals[degree - 1]}`,
            chord: leading,
            notes: closed(leading),
            role: 'dominant',
          },
          fieldCard(key, tetrad)(degree),
        ];
      };
      const sub = [two, substituteTo(one), one],
        hands = lead(sub, upper, RIGHT);
      return [
        {
          title: 'Dominantes secundários, aos pares',
          grid: true,
          cards: ([2, 3, 4, 6] as Degree[]).flatMap(target),
        },
        {
          title: `${nameOf(sub[1])} no lugar de ${nameOf(five)}`,
          cards: placed(sub, hands, ['IIm7', 'SubV7', 'I7M']),
        },
      ];
    },
    exercises: [
      {
        id: 'dominante-de',
        kind: 'play',
        title: 'Ache o dominante',
        how: 'O app mostra onde você quer chegar; toque o acorde de sétima que leva até lá.',
      },
      {
        id: 'em-cadeia',
        kind: 'score',
        title: 'Dominantes em cadeia',
        how: 'Cada nota de fora do tom resolve no compasso seguinte. Siga-a com o ouvido.',
      },
      {
        id: 'sub-cinco',
        kind: 'score',
        title: 'SubV7',
        how: 'O baixo desce de meio em meio tom, e a direita quase não muda.',
      },
      {
        id: 'qual-substituto',
        kind: 'choose',
        title: 'Qual é o substituto?',
        how: 'O SubV7 fica meio tom acima do acorde em que vai resolver.',
      },
      {
        id: 'baixo-andando',
        kind: 'score',
        title: 'Baixo caminhante',
        how: 'Decore só a esquerda primeiro. No tempo 4, ouça como a nota pede a próxima.',
      },
      {
        id: 'bossa',
        kind: 'score',
        title: 'Bossa nova',
        how: 'Clave de dois compassos: 1, “e” do 2 e 4; depois 2 e “e” do 3. Comece só com o ritmo da direita.',
      },
    ],
  },
];

export const exercises: readonly Exercise[] = levels.flatMap(level => level.exercises);
export const exerciseById = (id: string | undefined) => exercises.find(e => e.id === id);
export const levelOf = (id: ExerciseId) => levels.findIndex(level => level.exercises.some(e => e.id === id));
export const isHarmonyKey = (key: string | undefined): key is string => !!key && harmonyKeys.includes(key);

/** An exercise in a key, as it is kept in the results: "conchas.Bb". */
export const numberOf = (id: ExerciseId, key: string) => `${id}.${key}`;
/** The score of an exercise as a book of one piece, for the desk that checks the notes. */
export function harmonyBook(exercise: ScoreExercise, key: string): Book {
  const title = `${exercise.title} · ${keyName(key)}`;
  return {
    id: HARMONY_BOOK,
    title: 'Harmonia e jazz',
    pieces: [pieceOf(scoreRecipes[exercise.id](key), key, numberOf(exercise.id, key), title)],
    createdAt: '',
  };
}

/** An exercise is done in a key when its best result there is sure. */
export const isDone = (progress: ReadonlyMap<string, PieceProgress>, id: ExerciseId, key: string) =>
  (progress.get(numberOf(id, key))?.best ?? 0) >= SURE;
/** The one to go on with in a level: the first that is not done in this key. */
export const nextIn = (level: Level, progress: ReadonlyMap<string, PieceProgress>, key: string) =>
  level.exercises.find(e => !isDone(progress, e.id, key)) ?? level.exercises[0];
/** The exercise after another one, through all the levels. */
export const following = (id: ExerciseId): Exercise | undefined =>
  exercises[exercises.findIndex(e => e.id === id) + 1];
