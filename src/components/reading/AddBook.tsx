import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { plural } from '../../practice/stats';
import type { Book } from '../../sightreading/book';
import { importBook } from '../../sightreading/books';
import { errorText, type Notify } from '../common';

/** Brings the file of a book. Each one has its place: pieces to read in Leitura, technique in Aquecimento. */
export default function AddBook({
  className,
  use,
  onAdded,
  notify,
}: {
  className: string;
  /** The books of the screen where the button is. */
  use: Book['use'];
  onAdded: (book: Book) => void;
  notify: Notify;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const add = async (chosen: File | undefined) => {
    if (!chosen) return;
    setAdding(true);
    try {
      const { book, replaced } = await importBook(chosen);
      const count = book.pieces.length;
      if (book.use !== use) {
        const place =
          book.use === 'warmup' ? 'de técnica e está em Aquecimento' : 'de leitura e está em Leitura';
        notify(`“${book.title}” é um livro ${place}.`, 'info');
        return;
      }
      onAdded(book);
      notify(
        `${book.title}: ${
          use === 'warmup'
            ? `${plural(count, 'estudo pronto', 'estudos prontos')} para tocar`
            : `${plural(count, 'peça pronta', 'peças prontas')} para ler`
        }${replaced ? ' (livro atualizado)' : ''}.`,
        'success',
      );
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setAdding(false);
    }
  };
  return (
    <>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Arquivo do livro"
        onChange={e => {
          void add(e.target.files?.[0]);
          // The same file can be chosen again after a correction.
          e.target.value = '';
        }}
      />
      <button type="button" className={className} disabled={adding} onClick={() => file.current?.click()}>
        <Plus size={16} />
        Adicionar livro
      </button>
    </>
  );
}
