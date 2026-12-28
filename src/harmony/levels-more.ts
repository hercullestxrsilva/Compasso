import { chordText, keyName, pitchName, type Pitch } from '../sightreading/music';
import {
  borrowed,
  borrowedDegrees,
  closed,
  degreeRoot,
  dominantOf,
  inCircle,
  nameOf,
  near,
  notesOver,
  seventhOn,
  tetrad,
  triad,
  type Chord,
  type Degree,
  type Quality,
} from './chords';
import { upperTriads } from './drills-jazz';
import { fieldCard, four, noteOf, three, type ChordCard, type Level, type NotesCard } from './level';
import { notesOf, scaleForms, scaleOn, type ScaleForm } from './theory';

/** The last level of Harmonia and the last three of Jazz. */
const on = (key: string, degree: Degree, quality: Quality): Chord => ({
  root: degreeRoot(key, degree),
  quality,
});
const card = (label: string, chord: Chord): ChordCard => ({ label, chord, notes: closed(chord) });
const down = (note: Pitch): Pitch => ({ ...note, step: note.step - 7 });

export const moreLevels: readonly Level[] = [
  {
    id: 'emprestimos',
    track: 'harmonia',
    title: 'Cadências, empréstimos e modulação',
    goal: 'Como as frases terminam, de onde vêm os acordes de fora e como mudar de tom.',
    ideas: key => {
      const next = inCircle(key, 1);
      return [
        [
          'Quatro finais',
          `Perfeita: ${four(key, 5)} – ${three(key, 1)}. Plagal: ${three(key, 4)} – ${three(key, 1)}. Deceptiva: ${four(key, 5)} – ${three(key, 6)}. Suspensa: a frase para em ${three(key, 5)}.`,
        ],
        [
          'Empréstimo modal',
          `Um tom maior pode usar acordes do menor com a mesma tônica. O mais comum é ${nameOf(borrowed(key, 'IVm'))} no lugar de ${three(key, 4)}: uma nota desce meio tom, e a música escurece por um instante.`,
        ],
        [
          'Acorde pivô',
          `Para modular sem susto, passe por um acorde que os dois tons têm. ${three(key, 6)} é o VI de ${keyName(key)} e o II de ${keyName(next)}: depois dele, ${nameOf(dominantOf(triad(next, 1)))} leva a ${three(next, 1)}.`,
        ],
        [
          'Transpor é contar graus',
          'Escreva a progressão em números romanos uma vez só. Em cada tom, a armadura cuida do resto.',
        ],
      ];
    },
    board: key => [
      {
        title: 'Emprestados do tom menor',
        cards: borrowedDegrees.map(degree => card(degree, borrowed(key, degree))),
      },
      {
        title: `De ${keyName(key)} para ${keyName(inCircle(key, 1))}`,
        cards: [
          card('I', triad(key, 1)),
          card('VI = II', triad(key, 6)),
          card('V7 novo', dominantOf(triad(inCircle(key, 1), 1))),
          card('I novo', triad(inCircle(key, 1), 1)),
        ],
      },
    ],
    exercises: [
      {
        id: 'cadencias',
        kind: 'score',
        title: 'Os finais de frase',
        how: 'Perfeita, plagal, deceptiva, suspensa e perfeita de novo, a cada dois compassos.',
      },
      {
        id: 'que-cadencia',
        kind: 'choose',
        title: 'Que cadência é?',
        how: 'Veja os dois últimos acordes da frase e dê o nome.',
      },
      {
        id: 'ouvido-cadencias',
        kind: 'listen',
        title: 'De ouvido: que final é?',
        how: 'Ponto final, “amém”, surpresa ou vírgula?',
      },
      {
        id: 'emprestimos',
        kind: 'score',
        title: 'Acordes emprestados',
        how: 'Todos vêm do tom menor. Siga as notas com acidentes: quase todas descem.',
      },
      {
        id: 'emprestados',
        kind: 'play',
        title: 'Ache o emprestado',
        how: 'O app diz o grau; o ♭ quer dizer meio tom abaixo do grau da escala maior.',
      },
      {
        id: 'modulacao',
        kind: 'score',
        title: 'Ir e voltar',
        how: 'Uma modulação para o tom do V, com acorde pivô, e a volta para casa.',
      },
      {
        id: 'acorde-pivo',
        kind: 'choose',
        title: 'Ache a ponte',
        how: 'Só um dos acordes pertence aos dois tons.',
      },
      {
        id: 'transpor-grau',
        kind: 'play',
        title: 'Pelos graus, em outros tons',
        how: 'A mesma progressão em dois tons diferentes do que está aberto.',
      },
    ],
  },
  {
    id: 'extensoes',
    track: 'jazz',
    title: 'Extensões e alterações',
    goal: 'Nona, décima primeira e décima terceira: as notas acima da sétima.',
    ideas: key => {
      const five = seventhOn(key, 5);
      const tone = (degree: string) => pitchName(notesOf(near(five.root, 60), degree)[0]);
      return [
        [
          'Continue a pilha',
          'Depois da sétima vêm 9, 11 e 13. São as notas 2, 4 e 6 da escala, uma oitava acima.',
        ],
        [
          'O que combina',
          `Em ${four(key, 1)} e ${four(key, 2)}, a nona é sempre bem-vinda. No m7, a 11 também. No 7M, a 11 justa briga com a terça: use a ♯11.`,
        ],
        [
          'O dominante aceita tudo',
          `${nameOf(five)} pode ter 9 (${tone('9')}) e 13 (${tone('13')}), que soam abertas, ou ♭9 (${tone('b9')}), ♯9 (${tone('#9')}), ♯11 (${tone('#11')}) e ♭13 (${tone('b13')}), que apertam a tensão antes do I.`,
        ],
        [
          'O que tirar',
          'Com cinco ou mais sons, deixe de fora a quinta justa. Com baixista, a tônica também.',
        ],
      ];
    },
    board: key => [
      {
        title: 'Com nona e décima primeira',
        cards: (
          [
            ['I', 1, 'maj9'],
            ['II', 2, 'min9'],
            ['II', 2, 'min11'],
            ['VI', 6, 'min9'],
          ] as [string, Degree, Quality][]
        ).map(([label, degree, quality]) => card(label, on(key, degree, quality))),
      },
      {
        title: 'Cores do V7',
        cards: (['dom9', 'dom13', 'dom7b9', 'dom7s11', 'dom7alt'] as Quality[]).map(quality =>
          card('V', on(key, 5, quality)),
        ),
      },
    ],
    exercises: [
      {
        id: 'nonas',
        kind: 'score',
        title: 'II–V–I com 9 e 13',
        how: 'A direita não toca a tônica. De um acorde para o outro, no máximo um tom por dedo.',
      },
      {
        id: 'que-extensao',
        kind: 'choose',
        title: 'Que nota é?',
        how: 'Conte a partir da tônica do acorde, não do tom.',
      },
      {
        id: 'toque-extensoes',
        kind: 'play',
        title: 'Cinco notas',
        how: 'Leia a cifra e toque o acorde completo, em qualquer ordem e oitava.',
      },
      {
        id: 'ouvido-extensoes',
        kind: 'listen',
        title: 'De ouvido: que cor?',
        how: 'O mesmo acorde de sétima com 9, ♭9, 13 ou ♯11.',
      },
    ],
  },
  {
    id: 'vozes',
    track: 'jazz',
    title: 'Vozes abertas',
    goal: 'Drop 2, harmonia em quartas e tríades superiores.',
    ideas: key => {
      const five = seventhOn(key, 5);
      const upperTriad = nameOf({ root: notesOf(five.root, '2')[0], quality: 'major' });
      return [
        [
          'Drop 2',
          'Pegue um acorde de quatro notas juntas e desça a segunda de cima uma oitava. O som abre, e a melodia continua no topo.',
        ],
        [
          'Em quartas',
          `Em vez de terças, empilhe quartas. O som fica neutro e moderno; em ${four(key, 2)}, a forma com três quartas e uma terça em cima ficou ligada ao jazz modal.`,
        ],
        [
          'Tríades superiores',
          `Terça e sétima na esquerda, uma tríade comum na direita. ${upperTriad} sobre ${nameOf(five)} dá 9, ♯11 e 13 sem precisar pensar nota por nota.`,
        ],
        [
          'Uma ideia de cada vez',
          'Escolha uma forma e leve-a por todos os tons, seguindo o círculo das quintas, antes de misturar.',
        ],
      ];
    },
    board: key => {
      const drop = (degree: Degree): ChordCard => {
        const chord = tetrad(key, degree),
          [one, two, three, four] = closed(chord, 65);
        return { label: 'drop 2', chord, notes: [down(three), one, two, four] };
      };
      const five = seventhOn(key, 5);
      const colours = ['9 #11 13', 'b9 10 13', '8 #9 b13'];
      return [
        { title: 'Drop 2', cards: ([2, 5, 1] as Degree[]).map(drop) },
        {
          title: 'Quartas',
          cards: ([2, 3] as Degree[]).map((degree): ChordCard => {
            const chord = on(key, degree, 'min11');
            return { label: 'quartas', chord, notes: notesOf(near(chord.root, 50), '1 4 b7 b10 12') };
          }),
        },
        {
          title: `Tríades sobre ${nameOf(five)}`,
          cards: upperTriads.map(({ quality, colours: names }, i): ChordCard => {
            const root = near(five.root, 48);
            return {
              label: chordText(names).replace(' e ', ', '),
              chord: { root, quality },
              notes: [...notesOver(root, ['3', 'b7']), ...notesOf(root, colours[i])],
            };
          }),
        },
      ];
    },
    exercises: [
      {
        id: 'drop-2',
        kind: 'score',
        title: 'Drop 2 na volta',
        how: 'A esquerda toca a nota que desceu. As quatro vozes andam juntas, sem saltos.',
      },
      {
        id: 'quartal',
        kind: 'score',
        title: 'Acordes em quartas',
        how: 'A mesma forma sobe um tom e volta. Toque como pergunta e resposta.',
      },
      {
        id: 'estruturas',
        kind: 'score',
        title: 'Tríades superiores',
        how: 'O II–V–I três vezes, com outra tríade sobre o V em cada uma.',
      },
      {
        id: 'triade-superior',
        kind: 'choose',
        title: 'Que tríade vai em cima?',
        how: 'Da cifra com extensões para a tríade da mão direita.',
      },
    ],
  },
  {
    id: 'improviso',
    track: 'jazz',
    title: 'Improvisação',
    goal: 'Linhas que mostram a harmonia: arpejos, notas-alvo, cercos e cromatismo.',
    ideas: key => {
      const [five, one] = [tetrad(key, 5), tetrad(key, 1)];
      return [
        [
          'Mire na terça',
          `Se no tempo 1 você toca a terça do acorde, quem ouve percebe a harmonia sem acompanhamento. De ${nameOf(five)} para ${nameOf(one)}: ${pitchName(closed(five)[1])}, depois ${pitchName(closed(one)[1])}.`,
        ],
        [
          'Chegue por perto',
          'Uma nota meio tom abaixo ou acima, logo antes do alvo, dá direção à frase. Com as duas, é um cerco.',
        ],
        [
          'Escala do acorde',
          `Dórico no IIm7, mixolídio no V7, jônio no I7M: são as notas de ${keyName(key)}. O que muda é onde a frase apoia.`,
        ],
        [
          'Bebop',
          `No V7, some a sétima maior como passagem entre a tônica e a sétima menor. Com oito notas, os sons do acorde caem nos tempos.`,
        ],
        [
          'Frase é respiração',
          'Toque dois compassos e deixe dois em silêncio. Repita uma ideia mudando só o fim. No suingue, atrase um pouco a segunda colcheia; o app confere as colcheias iguais.',
        ],
      ];
    },
    board: key => {
      const scale = (degree: Degree, form: ScaleForm, chord: string): NotesCard => {
        const notes = scaleOn(degreeRoot(key, degree), form, 62);
        return {
          label: chord,
          name: noteOf(key, degree),
          about: `${scaleForms[form][0]}, para ${chord}`,
          notes,
          line: true,
        };
      };
      return [
        {
          title: 'Uma escala para cada acorde',
          cards: [
            scale(2, 'dorian', four(key, 2)),
            scale(5, 'mixolydian', four(key, 5)),
            scale(5, 'altered', nameOf(on(key, 5, 'dom7alt'))),
            scale(1, 'ionian', four(key, 1)),
          ],
        },
        { title: 'A sequência dos exercícios', cards: ([2, 5, 1] as Degree[]).map(fieldCard(key, tetrad)) },
      ];
    },
    exercises: [
      {
        id: 'arpejo-dois-cinco',
        kind: 'score',
        title: 'Arpejos no II–V–I',
        how: 'Só notas dos acordes, até a nona. A primeira nota de cada compasso é vizinha da anterior.',
      },
      {
        id: 'toque-alvo',
        kind: 'play',
        title: 'Notas-alvo',
        how: 'Uma nota por acorde: terça ou sétima. É o esqueleto de qualquer solo.',
      },
      {
        id: 'notas-alvo',
        kind: 'score',
        title: 'Aproximação cromática',
        how: 'No tempo 4, meio tom antes da próxima terça: primeiro por baixo, depois por cima.',
      },
      {
        id: 'cerco',
        kind: 'score',
        title: 'Cerco',
        how: 'A nota de cima, a de baixo e só então o alvo, no tempo 1.',
      },
      {
        id: 'bebop',
        kind: 'score',
        title: 'Escala bebop',
        how: 'No V7, a nota a mais fica entre os tempos. Aprenda devagar e com o mesmo dedilhado.',
      },
      {
        id: 'escala-acorde',
        kind: 'choose',
        title: 'Que escala usar?',
        how: 'Do acorde para a escala mais direta, incluindo o V alterado e o SubV7.',
      },
    ],
  },
];
