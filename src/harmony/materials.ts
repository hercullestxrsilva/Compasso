/** Where to go deeper: what the levels were based on, and the books that teachers recommend. */
export interface Material {
  title: string;
  by: string;
  about: string;
  kind: 'livro' | 'PDF' | 'site';
  /** In Portuguese, or in English. */
  language: 'pt' | 'en';
  /** Levels where it helps most, from 1. */
  levels: readonly number[];
  url?: string;
}

export const materials: readonly Material[] = [
  {
    title: 'Campo harmônico maior',
    by: 'Cursa',
    about: 'Como formar os acordes de qualquer tom, com funções e progressões.',
    kind: 'site',
    language: 'pt',
    levels: [1, 3],
    url: 'https://cursa.app/pt/artigo/campo-harmonico-maior-como-descobrir-os-acordes-de-qualquer-tonalidade',
  },
  {
    title: 'Cifragem de acordes',
    by: 'Fernando Lewis de Mattos, UFRGS',
    about: 'O que cada cifra quer dizer, das tríades ao SubV7.',
    kind: 'PDF',
    language: 'pt',
    levels: [1, 2, 9],
    url: 'https://www.ufrgs.br/fernandomattos/acervo/HARMONIA/Cifragem_de_Acordes.pdf',
  },
  {
    title: 'Harmonia & Improvisação, vol. 1 e 2',
    by: 'Almir Chediak (Irmãos Vitale)',
    about: 'Campos harmônicos, funções e escalas com repertório brasileiro.',
    kind: 'livro',
    language: 'pt',
    levels: [1, 2, 3, 5, 9],
  },
  {
    title: 'Harmonia – Método Prático, vol. 1 a 3',
    by: 'Ian Guest',
    about: 'Do acorde básico à harmonia da música popular, com exercícios graduados.',
    kind: 'livro',
    language: 'pt',
    levels: [1, 2, 3, 5, 9],
  },
  {
    title: 'Jazz piano handouts',
    by: 'Paul Johnston, Eastern Illinois University',
    about: 'Apostila de curso: campo a duas mãos, II–V–I sem tônica, baixo caminhante e blues.',
    kind: 'PDF',
    language: 'en',
    levels: [2, 4, 7, 8, 9],
    url: 'https://www.ux1.eiu.edu/~prjohnston/handouts/Piano.pdf',
  },
  {
    title: 'The Jazz Piano Book',
    by: 'Mark Levine (Sher Music)',
    about: 'Referência clássica do piano de jazz: posições, II–V–I, blues e repertório.',
    kind: 'livro',
    language: 'en',
    levels: [4, 7, 8, 9],
  },
  {
    title: 'Beginning Jazz Piano 1 e 2',
    by: 'Tim Richards (Schott)',
    about:
      'Método do zero, com peças curtas. Do mesmo autor: Exploring Jazz Piano e Improvising Blues Piano.',
    kind: 'livro',
    language: 'en',
    levels: [4, 6, 7],
    url: 'https://www.schott-music.com/en/tim-richards-piano-books',
  },
  {
    title: 'How to harmonize a melody line',
    by: 'Yamaha Music',
    about: 'Achar o tom, apoiar os tempos fortes e escolher os acordes.',
    kind: 'site',
    language: 'en',
    levels: [5],
    url: 'https://hub.yamaha.com/keyboards/k-how-to/how-to-harmonize-a-melody-line',
  },
  {
    title: 'The basics of stride piano',
    by: 'Yamaha Music',
    about: 'Baixo e acorde na esquerda, também em valsa e em balada.',
    kind: 'site',
    language: 'en',
    levels: [6],
    url: 'https://hub.yamaha.com/keyboards/k-how-to/the-basics-of-stride-piano',
  },
  {
    title: 'Playing Solo Jazz Piano (capítulo de amostra)',
    by: 'Jeremy Siskind',
    about: 'As três alturas da mão esquerda: baixo, concha e acorde sem tônica.',
    kind: 'PDF',
    language: 'en',
    levels: [4, 6, 8],
    url: 'https://jeremysiskind.com/wp-content/uploads/2022/12/Chapter-B-1.pdf',
  },
  {
    title: 'Jazz piano comping guide',
    by: 'Piano With Jonny',
    about: 'Charleston e outros ritmos de acompanhamento, do iniciante ao avançado.',
    kind: 'site',
    language: 'en',
    levels: [7],
    url: 'https://pianowithjonny.com/piano-lessons/jazz-piano-comping-guide-beginner-to-pro/',
  },
  {
    title: 'Rootless voicings',
    by: 'The Jazz Piano Site',
    about: 'As formas A e B, com exemplos. O site tem lições de todos os temas dos níveis 4 a 9.',
    kind: 'site',
    language: 'en',
    levels: [8, 9],
    url: 'https://www.thejazzpianosite.com/jazz-piano-lessons/jazz-chord-voicings/rootless-voicings/',
  },
  {
    title: 'Free practice materials',
    by: 'Phil DeGreg',
    about: 'Folhas de estudo gratuitas do autor de Jazz Keyboard Harmony.',
    kind: 'site',
    language: 'en',
    levels: [4, 8],
    url: 'https://phildegreg.com/teaching/free-practice-materials/',
  },
  {
    title: 'O Piano Brasileiro',
    by: 'Turi Collura',
    about: 'Levadas de bossa, samba e outros ritmos ao piano.',
    kind: 'livro',
    language: 'pt',
    levels: [6, 9],
  },
];
