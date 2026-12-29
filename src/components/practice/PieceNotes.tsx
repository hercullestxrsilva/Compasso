import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FolderOpen, Music2 } from 'lucide-react';
import { db } from '../../db';
import { searchKey, type Piece } from '../../domain';
import { addWithNotes, giveNotes, titleKey } from '../../practice/piece-study';
import { exerciseOf, type Book, type BookPiece } from '../../sightreading/book';
import { keepBook, readBook } from '../../sightreading/books';
import { includedBeside, includedPieces } from '../../sightreading/included';
import { errorText, Field, Modal, type Notify } from '../common';
import { pieceNumber } from '../reading/BookPicker';

/** The same piece in the repertoire, even when a file named it. */
const sameTitle = (title: string, composer: string) => (piece: Piece) =>
  titleKey(piece.title, composer) === titleKey(title, composer);

/**
 * Where the notes of a piece come from: the ones already in the repertoire, the ones that come with the app, the
 * books (of the student and of the app) and a file. With `target`, the notes go to that piece.
 */
export default function PieceNotes({
  target,
  pieces,
  onChosen,
  onClose,
  notify,
}: {
  target?: Piece;
  pieces: Piece[];
  onChosen: (pieceId: string) => void;
  onClose: () => void;
  notify: Notify;
}) {
  const own = useLiveQuery(() => db.readingBooks.orderBy('createdAt').toArray()) ?? [];
  const books = [...own, ...includedBeside(own)];
  const file = useRef<HTMLInputElement>(null);
  const [bookId, setBookId] = useState(''),
    [number, setNumber] = useState(''),
    [saving, setSaving] = useState(false);
  const book = books.find(b => b.id === bookId) ?? books[0];
  const chosen = book?.pieces.find(p => p.number === number) ?? book?.pieces[0];
  const ready = target ? [] : pieces.filter(p => p.notes && !p.warmup);
  /** The same piece may be in the repertoire already, with its score: it gets the notes. */
  const known = (is: (piece: Piece) => boolean) => pieces.find(p => !p.warmup && is(p));
  const give = async (title: string, composer: string, notes: BookPiece, is = sameTitle(title, composer)) => {
    setSaving(true);
    try {
      // Fails here, and not in the middle of the study.
      exerciseOf(notes);
      const mine = target ?? known(is);
      if (mine) await giveNotes(mine.id, notes);
      if (mine && !target && mine.title !== title)
        notify(`As notas foram para “${mine.title}”, que já estava no seu repertório.`, 'success');
      onChosen(mine?.id ?? (await addWithNotes(title, composer, notes)));
    } catch (error) {
      setSaving(false);
      notify(`Não foi possível guardar as notas. ${errorText(error)}`, 'error');
    }
  };
  /** From a book of one piece, its name is enough. */
  const take = (from: Pick<Book, 'title' | 'composer' | 'pieces'>, piece: BookPiece) =>
    give(
      from.pieces.length === 1 ? piece.title : `${piece.title} (${from.title}, ${pieceNumber(piece.number)})`,
      from.composer ?? '',
      piece,
    );
  const open = async (from: File | undefined) => {
    if (!from) return;
    try {
      const content = await readBook(from);
      // A piece of the repertoire is not a book to read from: it goes straight to the desk.
      if (content.pieces.length === 1) return await take(content, content.pieces[0]);
      const { book: added } = await keepBook(content);
      setBookId(added.id);
      setNumber('');
      notify(`${added.title}: escolha a peça.`, 'success');
    } catch (error) {
      notify(errorText(error), 'error');
    }
  };
  const included = includedPieces.filter(
    ({ known: is }) => target || !ready.some(p => is.test(searchKey(p.title))),
  );
  return (
    <Modal title={target ? 'As notas da peça' : 'Que peça você vai tocar?'} onClose={onClose}>
      <div className="piece-notes">
        {target && (
          <p>
            Para conferir o que você toca em <strong>{target.title}</strong>, o app precisa das notas dela.
            Escolha a mesma peça abaixo.
          </p>
        )}
        {ready.length > 0 && (
          <section aria-labelledby="notas-prontas">
            <h3 id="notas-prontas">No seu repertório</h3>
            {ready.map(piece => (
              <button
                key={piece.id}
                type="button"
                className="piece-notes-item"
                onClick={() => onChosen(piece.id)}
              >
                <Music2 size={18} aria-hidden="true" />
                <span>
                  <strong>{piece.title}</strong>
                  {piece.composer && <small>{piece.composer}</small>}
                </span>
              </button>
            ))}
          </section>
        )}
        {included.length > 0 && (
          <section aria-labelledby="notas-do-app">
            <h3 id="notas-do-app">Vem com o Compasso</h3>
            {included.map(piece => (
              <button
                key={piece.id}
                type="button"
                className="piece-notes-item"
                disabled={saving}
                onClick={() =>
                  void give(piece.title, piece.composer, piece.notes, p =>
                    piece.known.test(searchKey(p.title)),
                  )
                }
              >
                <Music2 size={18} aria-hidden="true" />
                <span>
                  <strong>{piece.title}</strong>
                  <small>{piece.composer}</small>
                </span>
              </button>
            ))}
            {included.map(piece => (
              <p key={piece.id} className="hint">
                {piece.credit}
              </p>
            ))}
          </section>
        )}
        {book && chosen && (
          <section aria-labelledby="notas-dos-livros">
            <h3 id="notas-dos-livros">De um livro</h3>
            <Field label="Livro">
              <select
                value={book.id}
                onChange={e => {
                  setBookId(e.target.value);
                  setNumber('');
                }}
              >
                {books.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Peça">
              <select value={chosen.number} onChange={e => setNumber(e.target.value)}>
                {book.pieces.map(p => (
                  <option key={p.number} value={p.number}>
                    {p.number} · {p.title}
                  </option>
                ))}
              </select>
            </Field>
            <button type="button" className="btn" disabled={saving} onClick={() => void take(book, chosen)}>
              Usar esta peça
            </button>
          </section>
        )}
        <section aria-labelledby="notas-de-arquivo">
          <h3 id="notas-de-arquivo">De um arquivo</h3>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Arquivo da peça"
            onChange={e => {
              void open(e.target.files?.[0]);
              // The same file can be chosen again after a correction.
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn secondary"
            disabled={saving}
            onClick={() => file.current?.click()}
          >
            <FolderOpen size={17} aria-hidden="true" />
            Abrir arquivo da peça
          </button>
          <p className="hint">
            É o arquivo .json de uma peça já transcrita para o Compasso. O app não lê as notas de um PDF ou de
            uma foto.
          </p>
        </section>
      </div>
    </Modal>
  );
}
