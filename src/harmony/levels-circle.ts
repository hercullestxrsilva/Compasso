import { keyName, pitchName } from '../sightreading/music';
import {
  closed,
  degreeRoot,
  inCircle,
  nameOf,
  relativeMinor,
  seventhOn,
  tetrad,
  triad,
  type Degree,
} from './chords';
import { changed, placeOf, signatureText } from './drills-circle';
import { fieldCard, four, noteOf, type ChordCard, type Level } from './level';

/** Círculo das quintas: the keys and their signatures, and then what the circle says about chords. */
export const circleLevels: readonly Level[] = [
  {
    id: 'armaduras',
    track: 'circulo',
    title: 'As doze tonalidades',
    goal: 'Onde fica cada tom, quantos acidentes tem e qual é o seu relativo menor.',
    circle: true,
    ideas: key => {
      const [next, before] = [inCircle(key, 1), inCircle(key, -1)];
      const [old, fresh] = changed(key, 1);
      return [
        [
          'De quinta em quinta',
          `No sentido horário, cada passo sobe uma quinta justa: de ${noteOf(key, 1)} vai para ${noteOf(next, 1)}. No anti-horário, desce uma quinta: de ${noteOf(key, 1)} vai para ${noteOf(before, 1)}. Depois de doze passos, volta ao começo.`,
        ],
        [
          'Um acidente por passo',
          `${keyName(key)[0].toUpperCase()}${keyName(key).slice(1)} fica ${placeOf(key)}: ${signatureText(key)}. Para ${keyName(next)}, uma nota muda: ${old} vira ${fresh}.`,
        ],
        [
          'A ordem',
          'Os sustenidos entram em quintas: Fá, Dó, Sol, Ré, Lá, Mi, Si. Os bemóis entram na ordem contrária: Si, Mi, Lá, Ré, Sol, Dó, Fá.',
        ],
        [
          'Dois atalhos',
          'Com sustenidos, o tom maior fica meio tom acima do último. Com dois ou mais bemóis, é o penúltimo.',
        ],
        [
          'O anel de dentro',
          `Cada tom maior divide a armadura com um menor, uma terça menor abaixo: ${keyName(key)} e ${keyName(relativeMinor(key))}.`,
        ],
      ];
    },
    board: key => [
      {
        title: 'O tom, seus vizinhos e os relativos',
        cards: [-1, 0, 1].flatMap((steps): ChordCard[] => {
          const k = inCircle(key, steps);
          return ([1, 6] as Degree[]).map(degree => {
            const chord = triad(k, degree);
            return { label: degree === 1 ? 'maior' : 'relativo', chord, notes: closed(chord) };
          });
        }),
      },
    ],
    exercises: [
      {
        id: 'ache-no-circulo',
        kind: 'circle',
        title: 'Ache no círculo',
        how: 'O círculo aparece sem nomes. Toque no lugar de cada tom, contando as quintas a partir de Dó.',
      },
      {
        id: 'quantos-acidentes',
        kind: 'choose',
        title: 'Quantos acidentes?',
        how: 'Do nome do tom para a armadura.',
      },
      {
        id: 'que-tom',
        kind: 'circle',
        title: 'Da armadura ao tom',
        how: 'O caminho contrário: veja os acidentes e toque no tom maior.',
      },
      {
        id: 'ordem-acidentes',
        kind: 'choose',
        title: 'A ordem dos acidentes',
        how: 'Fá, Dó, Sol, Ré, Lá, Mi, Si para os sustenidos; de trás para a frente para os bemóis.',
      },
      {
        id: 'relativo-maior',
        kind: 'circle',
        title: 'Relativos',
        how: 'O app diz o tom menor; toque no maior que tem a mesma armadura.',
      },
      {
        id: 'toque-vizinho',
        kind: 'play',
        title: 'O vizinho no teclado',
        how: 'Uma quinta acima ou abaixo: toque o acorde maior que está ali.',
      },
      {
        id: 'volta-circulo',
        kind: 'score',
        title: 'A volta completa',
        how: 'Os doze acordes maiores no sentido anti-horário. A direita quase não sai do lugar.',
      },
    ],
  },
  {
    id: 'circulo-acordes',
    track: 'circulo',
    title: 'O círculo nos acordes',
    goal: 'Por que o círculo explica progressões, tons vizinhos e cadeias de dominantes.',
    circle: true,
    ideas: key => [
      [
        'I, IV e V são vizinhos',
        `Em ${keyName(key)}, o IV (${noteOf(key, 4)}) está à esquerda e o V (${noteOf(key, 5)}), à direita. Os três relativos menores logo abaixo são II, VI e III: seis acordes do tom em um pedaço do círculo.`,
      ],
      [
        'A música anda para a esquerda',
        `Descer uma quinta é o movimento de baixo mais forte. ${four(key, 2)} – ${four(key, 5)} – ${four(key, 1)} são três passos seguidos no sentido anti-horário.`,
      ],
      [
        'O ciclo dentro do tom',
        'I–IV–VII–III–VI–II–V–I passa por todos os acordes do campo. Entre o IV e o VII a quinta é diminuta, para não sair da escala.',
      ],
      [
        'Dominantes em cadeia',
        `Se todos viram acordes de 7, cada um é o dominante do seguinte: ${([3, 6, 2, 5] as Degree[]).map(d => nameOf(seventhOn(key, d))).join(' – ')}.`,
      ],
      [
        'Tons vizinhos',
        `Um passo no círculo muda uma nota só, e por isso as músicas modulam mais para ${keyName(inCircle(key, 1))}, ${keyName(inCircle(key, -1))} e os relativos.`,
      ],
    ],
    board: key => [
      {
        title: 'O ciclo dentro do tom',
        grid: true,
        cards: ([1, 4, 7, 3, 6, 2, 5, 1] as Degree[]).map(fieldCard(key, tetrad)),
      },
      {
        title: 'Dominantes em cadeia',
        grid: true,
        cards: ([3, 6, 2, 5] as Degree[]).map((degree): ChordCard => {
          const chord = seventhOn(key, degree);
          return { label: pitchName(degreeRoot(key, degree)), chord, notes: closed(chord), role: 'dominant' };
        }),
      },
    ],
    exercises: [
      {
        id: 'quarto-e-quinto',
        kind: 'circle',
        title: 'IV e V de cada tom',
        how: 'O IV mora à esquerda e o V, à direita. Responda sem contar nos dedos.',
      },
      {
        id: 'tons-vizinhos',
        kind: 'choose',
        title: 'Tons vizinhos',
        how: 'Ache o tom que muda só uma nota.',
      },
      {
        id: 'ciclo-diatonico',
        kind: 'score',
        title: 'O ciclo do tom',
        how: 'Os sete acordes em ordem de quintas. Segure as notas em comum na direita.',
      },
      {
        id: 'ciclo-acordes',
        kind: 'play',
        title: 'O ciclo sem partitura',
        how: 'A mesma sequência, só pelos graus: I, IV, VII, III, VI, II, V, I.',
      },
      {
        id: 'cadeia-quintas',
        kind: 'score',
        title: 'Dominantes em cadeia',
        how: 'Direita com terça e sétima: de um acorde para o outro, cada dedo desce meio tom.',
      },
      {
        id: 'sete-em-quintas',
        kind: 'play',
        title: 'Sétimas em volta do círculo',
        how: 'Oito acordes de sétima seguidos, sempre uma quinta abaixo, até o V do tom.',
      },
    ],
  },
];
