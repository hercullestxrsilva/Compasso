import { useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { plural } from '../../practice/stats';
import type { Book } from '../../sightreading/book';
import { importBook, removeBook } from '../../sightreading/books';
import type { PrintedExercise } from '../../sightreading/generator';
import type { PieceProgress } from '../../sightreading/model';
import { errorText, Field, useConfirm, type Notify } from '../common';

const figures: Record<string, string> = { e: '♪', q: '♩', 'q.': '♩.', h: 'mínima', 'h.': 'mínima pontuada' };
/** "♩ = 96", as the book asks. */
export function tempoText(book: Book, number: string) {
  const tempo = book.pieces.find(p => p.number === number)?.tempo;
  if (!tempo) return '';
  return `${tempo.text ? `${tempo.text}, ` : ''}${figures[tempo.figure]} = ${tempo.bpm}`;
}
/** Book numbers get "nº"; "Ex. 1d" already says what it is. */
export const pieceNumber = (number: string) => (/^\d/.test(number) ? `nº ${number}` : number);

export default function BookPicker({
  books,
  book,
  exercise,
  problem,
  progress,
  busy,
  onOpen,
  notify,
}: {
  books: Book[];
  book: Book | null;
  exercise: PrintedExercise | null;
  /** Why the chosen piece cannot be opened. */
  problem: string;
  progress: ReadonlyMap<string, PieceProgress>;
  busy: boolean;
  onOpen: (book: string, piece: string) => void;
  notify: Notify;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const confirm = useConfirm();

  const add = async (chosen: File | undefined) => {
    if (!chosen) return;
    setAdding(true);
    try {
      const { book: added, replaced } = await importBook(chosen);
      onOpen(added.id, added.pieces[0].number);
      notify(
        `${added.title}: ${plural(added.pieces.length, 'peça pronta', 'peças prontas')} para ler${replaced ? ' (livro atualizado)' : ''}.`,
        'success',
      );
    } catch (error) {
      notify(errorText(error), 'error');
    } finally {
      setAdding(false);
    }
  };
  const remove = async (gone: Book) => {
    const yes = await confirm({
      title: `Remover “${gone.title}”?`,
      message:
        'As peças saem da Leitura. Seus resultados continuam no histórico, e você pode adicionar o arquivo de novo quando quiser.',
      confirmLabel: 'Remover livro',
      danger: true,
    });
    if (!yes) return;
    await removeBook(gone.id);
    const next = books.find(b => b.id !== gone.id);
    onOpen(next?.id ?? '', next?.pieces[0].number ?? '');
  };

  const picker = (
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
      <button
        type="button"
        className={book ? 'btn small secondary' : 'btn'}
        disabled={adding}
        onClick={() => file.current?.click()}
      >
        <Plus size={16} />
        Adicionar livro
      </button>
    </>
  );
  if (!book)
    return (
      <div className="reading-book-start">
        <BookOpen size={22} aria-hidden="true" />
        <p>
          <strong>Leia as peças de um livro, uma a uma.</strong> Adicione o arquivo de um livro já transcrito
          para o Compasso. Ele fica só neste aparelho e no seu backup.
        </p>
        {picker}
      </div>
    );

  const at = book.pieces.findIndex(p => p.number === exercise?.printed.number),
    piece = book.pieces[at];
  const read = book.pieces.filter(p => progress.has(p.number)).length;
  const step = (by: number) => onOpen(book.id, book.pieces[at + by].number);
  const label = (number: string, title: string) => {
    const best = progress.get(number);
    return `${number} · ${title}${best ? (best.best === undefined ? ' ✓' : ` ✓ ${best.best}%`) : ''}`;
  };
  return (
    <div className="reading-book">
      {books.length > 1 && (
        <Field label="Livro">
          <select
            value={book.id}
            onChange={e => {
              const next = books.find(b => b.id === e.target.value)!;
              onOpen(next.id, next.pieces[0].number);
            }}
          >
            {books.map(b => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="reading-piece">
        <Field label={books.length > 1 ? 'Peça' : `Peça · ${book.title}`}>
          <select value={piece?.number ?? ''} onChange={e => onOpen(book.id, e.target.value)}>
            {!piece && <option value="">Escolha uma peça</option>}
            {book.pieces.map(p => (
              <option key={p.number} value={p.number}>
                {label(p.number, p.title)}
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          className="icon-btn"
          aria-label="Peça anterior"
          disabled={busy || at < 1}
          onClick={() => step(-1)}
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Próxima peça"
          disabled={busy || at < 0 || at === book.pieces.length - 1}
          onClick={() => step(1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      {problem && (
        <p className="reading-problem" role="alert">
          {problem}
        </p>
      )}
      <p className="hint">
        {read
          ? `${read} de ${plural(book.pieces.length, 'peça lida', 'peças lidas')}.`
          : `${plural(book.pieces.length, 'peça', 'peças')}, na ordem do livro.`}
      </p>
      <div className="reading-book-actions">
        {picker}
        <button type="button" className="btn small secondary" onClick={() => void remove(book)}>
          <Trash2 size={15} />
          Remover livro
        </button>
      </div>
    </div>
  );
}
