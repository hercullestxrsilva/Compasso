import { keyName, pitchName } from '../sightreading/music';
import { closed, degrees, inCircle, near, degreeRoot, scaleNote, tetrad, triad, type Degree } from './chords';
import { fieldCard, four, noteOf, three, type Level, type NotesCard } from './level';

/** De ouvido: functional ear training, from the tonic to tunes, chords and changes of key. */
const pull = [
  'casa, repouso',
  'desce para o 1',
  'estável, dá a cor',
  'desce para o 3',
  'estável e aberto',
  'desce para o 5',
  'sobe para o 1',
];
const chain = (key: string, list: Degree[]) => list.map(fieldCard(key, triad));

export const earLevels: readonly Level[] = [
  {
    id: 'sentir-tom',
    track: 'ouvido',
    title: 'Sentir o tom',
    goal: 'Reconhecer a tônica e o lugar de cada nota em relação a ela.',
    ideas: key => [
      [
        'Primeiro, a casa',
        `Toda música tonal tem uma nota de repouso. Em ${keyName(key)} é ${noteOf(key, 1)}. Pare a música em qualquer ponto e cante a nota onde ela poderia acabar: é a tônica.`,
      ],
      [
        'Ouça o lugar, não o nome',
        'O 5 soa como 5 em todos os tons. Treinando os graus, o que você aprende em um tom vale nos outros onze.',
      ],
      [
        'Estáveis e inquietas',
        '1, 3 e 5 descansam. As outras puxam para a vizinha: 7 sobe para 1, 4 desce para 3, 2 desce para 1 e 6 desce para 5.',
      ],
      ['Cante', 'Antes de responder, cante a nota e ande até a tônica. A voz mostra se você ouviu mesmo.'],
    ],
    board: key => {
      const tonic = near(degreeRoot(key, 1), 62);
      return [
        {
          title: 'Os graus e para onde vão',
          cards: degrees.map((degree): NotesCard => {
            const note = scaleNote(key, tonic, degree);
            const next = [null, 1, null, 3, null, 5, 8][degree - 1];
            return {
              label: `${degree}`,
              name: pitchName(note),
              about: `${degree}º grau: ${pull[degree - 1]}`,
              notes: next ? [note, scaleNote(key, tonic, next)] : [note],
              line: true,
            };
          }),
        },
      ];
    },
    exercises: [
      {
        id: 'tonica-ouvido',
        kind: 'listen',
        title: 'Terminou em casa?',
        how: 'Os acordes apresentam o tom. Diga se a frase repousou na tônica ou ficou no ar.',
      },
      {
        id: 'graus-estaveis',
        kind: 'listen',
        title: 'Graus 1, 3 e 5',
        how: 'Só as três notas estáveis. Passe para o próximo quando elas saírem sem pensar.',
      },
      {
        id: 'graus-ouvido',
        kind: 'listen',
        title: 'Os sete graus',
        how: 'Agora com as notas inquietas. Sinta para onde cada uma quer ir.',
      },
      {
        id: 'toque-grau',
        kind: 'echo',
        title: 'Ache a nota no piano',
        how: 'Ouça a nota e toque-a, de preferência na primeira tentativa.',
      },
    ],
  },
  {
    id: 'ouvir-acordes',
    track: 'ouvido',
    title: 'Baixo e acordes',
    goal: 'Tirar a harmonia de uma música começando pela nota mais grave.',
    ideas: key => [
      [
        'Comece pelo baixo',
        'A nota mais grave costuma ser a fundamental do acorde. Quem acha o baixo já tem metade da cifra.',
      ],
      [
        'Depois, maior ou menor',
        `No campo de ${keyName(key)}, o baixo já sugere o tipo: sobre ${noteOf(key, 1)}, ${noteOf(key, 4)} e ${noteOf(key, 5)}, maior; sobre ${noteOf(key, 2)}, ${noteOf(key, 3)} e ${noteOf(key, 6)}, menor.`,
      ],
      [
        'Ouça a função',
        `Pergunte se o acorde descansa, anda ou pede volta. ${three(key, 1)} e ${three(key, 6)} dividem duas notas, e é o baixo que os separa.`,
      ],
      [
        'Reconheça blocos',
        'As progressões mais comuns viram palavras: com o tempo, você ouve I–V–VI–IV inteiro, e não quatro acordes.',
      ],
    ],
    board: key => [
      { title: 'I–IV–V–I', cards: chain(key, [1, 4, 5, 1]) },
      { title: 'I–V–VI–IV', cards: chain(key, [1, 5, 6, 4]) },
      { title: 'I–VI–IV–V', cards: chain(key, [1, 6, 4, 5]) },
      { title: 'I–IV–I–V', cards: chain(key, [1, 4, 1, 5]) },
    ],
    exercises: [
      {
        id: 'baixo-ouvido',
        kind: 'echo',
        title: 'Toque o baixo',
        how: 'Quatro acordes. Toque só a nota mais grave de cada um; use Ouvir de novo à vontade.',
      },
      {
        id: 'funcao-ouvido',
        kind: 'listen',
        title: 'Que função tem?',
        how: 'Tônica, subdominante ou dominante, só pelo som.',
      },
      {
        id: 'progressao-ouvido',
        kind: 'listen',
        title: 'Que progressão é?',
        how: 'Quatro sequências muito usadas. Compare com o quadro antes de começar.',
      },
    ],
  },
  {
    id: 'tirar-melodias',
    track: 'ouvido',
    title: 'Melodias de ouvido',
    goal: 'Repetir, harmonizar e transpor uma melodia sem partitura.',
    ideas: key => [
      [
        'Cante antes de tocar',
        'Se você consegue cantar, já ouviu. Procurar tecla por tecla treina a mão, não o ouvido.',
      ],
      [
        'Pense em graus',
        `“3 2 1” é ${[3, 2, 1].map(d => noteOf(key, d as Degree)).join(' ')} em ${keyName(key)} e ${[3, 2, 1].map(d => noteOf(inCircle(key, 1), d as Degree)).join(' ')} em ${keyName(inCircle(key, 1))}. É assim que se toca em qualquer tom.`,
      ],
      [
        'Repare no desenho',
        'A frase sobe, desce ou repete? Anda por vizinhas ou salta? Quase todo salto cai em 1, 3 ou 5.',
      ],
      [
        'Ponha os acordes',
        `Teste ${three(key, 1)}, ${three(key, 4)} e ${four(key, 5)} sob as notas dos tempos fortes, como em Harmonia, “Que acorde tocar”.`,
      ],
      [
        'Quando o tom muda',
        'Se a frase repousa e a nota de casa não é mais a mesma, a música modulou. Procure a nova tônica.',
      ],
      [
        'Improvise sem papel',
        'Depois de cada rodada, toque a última frase e responda com outra sua, terminando na tônica.',
      ],
    ],
    board: key => [
      {
        title: 'Para harmonizar',
        cards: [fieldCard(key, triad)(1), fieldCard(key, triad)(4), fieldCard(key, tetrad)(5)],
      },
      {
        title: 'As tônicas vizinhas',
        cards: [inCircle(key, -1), key, inCircle(key, 1)].map(k => ({
          label: keyName(k),
          chord: triad(k, 1),
          notes: closed(triad(k, 1)),
        })),
      },
    ],
    exercises: [
      {
        id: 'eco',
        kind: 'echo',
        title: 'Eco de três notas',
        how: 'O app toca, você repete. A primeira nota é dada.',
      },
      {
        id: 'frase-ouvido',
        kind: 'echo',
        title: 'Frases de seis notas',
        how: 'Sem a primeira nota. Ache a tônica com os acordes e conte os graus.',
      },
      {
        id: 'harmonize-ouvido',
        kind: 'listen',
        title: 'Que acorde vai embaixo?',
        how: 'Ouça a melodia e escolha entre I, IV e V7.',
      },
      {
        id: 'transpor-ouvido',
        kind: 'echo',
        title: 'Agora em outro tom',
        how: 'Você ouve em um tom e toca em outro. Guarde os graus, não as teclas.',
      },
      {
        id: 'modulou',
        kind: 'listen',
        title: 'O tom mudou?',
        how: 'Diga se a música ficou em casa ou foi para um tom vizinho.',
      },
    ],
  },
];
