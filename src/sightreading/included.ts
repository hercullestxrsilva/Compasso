import { searchKey } from '../domain';
import type { Book, BookPiece } from './book';
import germer1 from './czerny-germer-1.json';
import germer2 from './czerny-germer-2.json';

/** A piece that comes with the app, with its notes. */
export interface IncludedPiece {
  id: string;
  title: string;
  composer: string;
  /** Where the notes come from. */
  credit: string;
  /** Finds the piece in the repertoire of the student, by its title without accents (see searchKey). */
  known: RegExp;
  notes: BookPiece;
}

/**
 * Bach's prelude is in the public domain. The notes were written here from the edition of the Mutopia Project
 * (Mutopia-2008/11/06-1593), typeset by Hajo Dezelski from the Bach-Gesellschaft edition, volume 36 (1890), and
 * licensed under CC BY-SA 3.0. Where its two parts of a staff move together they are chords here.
 */
const bwv939: IncludedPiece = {
  id: 'bwv-939',
  title: 'Pequeno prelúdio em dó maior, BWV 939',
  composer: 'J. S. Bach',
  credit:
    'Notas da edição do Mutopia Project (Hajo Dezelski, CC BY-SA 3.0), feita a partir da Bach-Gesellschaft de 1890.',
  known: /\bbwv\W*939\b/,
  notes: {
    number: '1',
    title: 'Pequeno prelúdio em dó maior, BWV 939',
    meter: '4/4',
    right: [
      're c4e e4e g4e e4e c4e bb4e g4e',
      'a4e c4e f4e a4e f4e c4e c5e a4e',
      'b4e g4e b4e d5e b4e g4e f5e d5e',
      '[g4,c5,e5]h r [g4,c5,e5]',
      '[a4,c5,d5]h r [a4,c5,d5]',
      '[g4,b4,d5]e g4e b4e d5e [g4,b4] [b4,e5]',
      'c5h r [e4,a4,c5]~',
      '[e4,a4,c5]e d4e f#4e a4e f#4e d4e c5e a4e',
      'b4e g4e b4e d5e b4e g4e f5e d5e',
      'e5e g4e c5e e5e c5e g4e g5e e5e',
      'f#5e a4e c5e f#5e c5e a4e a5e f#5e',
      '[b4,d5,g5]h r b4',
      'c5e e5e g5e c6e g5e e5e bb5e g5e',
      'a5s g5s f5s e5s d5s c5s b4s a4s b4s g4s a4s b4s c5s d5s e5s f5s',
      'g5 [g4,c5]h [d4,b4]',
      '[e4,c5]w',
    ].join(' | '),
    left: [
      '[c2,c3]w~',
      '[c2,c3]w~',
      '[c2,c3]w',
      're c3e e3e g3e e3e c3e c4e e3e',
      'f#3e d3e f#3e a3e f#3e d3e d4e f#3e',
      'g3h r g3',
      'a3e a2e c3e e3e c3e a2e g3e e3e',
      'f#3h r d3',
      'g3m g2 g3m g2',
      'g3m g2 g3m g2',
      'g3m g2 g3m g2',
      'g3e g2e b2e d3e b2e g2e f3e d3e',
      'e3e c3e e3e g3e e3e c3e c4e e3e',
      'f3w~',
      'f3e d3e e3e c3e g3 g2',
      'c2w',
    ].join(' | '),
  },
};

export const includedPieces: readonly IncludedPiece[] = [bwv939];

const technique = (id: string, file: { title: string; composer: string; pieces: unknown }): Book => ({
  id,
  title: file.title,
  composer: file.composer,
  use: 'warmup',
  // Checked by the tests with the reader of the files.
  pieces: file.pieces as Book['pieces'],
  createdAt: '',
});
/**
 * Books that come with the app. Czerny is in the public domain, and so are the choice and the fingering of
 * Heinrich Germer (1837–1913), copied from the edition of Wilhelm Hansen, no. 300.
 */
export const includedBooks: readonly Book[] = [
  technique('czerny-germer-1', germer1),
  technique('czerny-germer-2', germer2),
];
/** The id of the book of the app with this title: the same book from a file goes on with the same results. */
export const includedBookId = (title: string) =>
  includedBooks.find(b => searchKey(b.title) === searchKey(title))?.id;
/** The books of the app, except the ones the student already had from a file: that copy has the results. */
export const includedBeside = (own: readonly Pick<Book, 'title'>[]) =>
  includedBooks.filter(b => !own.some(o => searchKey(o.title) === searchKey(b.title)));
