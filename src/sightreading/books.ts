import { db } from '../db';
import { now, searchKey, uid } from '../domain';
import { BookError, parseBook, type Book } from './book';

/** Far above any book of notes in text; a wrong file is refused before it is read. */
const MAX_BYTES = 5 * 1024 * 1024;

type BookContent = ReturnType<typeof parseBook>;
export async function readBook(file: File): Promise<BookContent> {
  if (file.size > MAX_BYTES) throw new BookError('Este arquivo não é um livro de leitura do Compasso.');
  return parseBook(await file.text());
}
/** Keeps the book of a file. The same title again replaces the book, and the results stay with it. */
export const importBook = async (file: File) => keepBook(await readBook(file));
export async function keepBook(content: BookContent): Promise<{ book: Book; replaced: boolean }> {
  return db.transaction('rw', db.readingBooks, async () => {
    const known = (await db.readingBooks.toArray()).find(
      b => searchKey(b.title) === searchKey(content.title),
    );
    const book: Book = { ...content, id: known?.id ?? uid(), createdAt: known?.createdAt ?? now() };
    await db.readingBooks.put(book);
    return { book, replaced: !!known };
  });
}
/** The results of its pieces stay in the history. */
export const removeBook = (id: string) => db.readingBooks.delete(id);
