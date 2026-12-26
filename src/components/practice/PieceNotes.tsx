import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Music2 } from 'lucide-react';
import { db } from '../../db';
import { searchKey, type Piece } from '../../domain';
import { addWithNotes, giveNotes } from '../../practice/piece-study';
import { exerciseOf, type BookPiece } from '../../sightreading/book';
import { includedPieces } from '../../sightreading/included';
import { errorText, Field, Modal, type Notify } from '../common';
import { pieceNumber } from '../reading/BookPicker';

/**
 * Where the notes of a piece come from: the ones already in the repertoire, the ones that come with the app and
 * the books that the student added. With `target`, the notes go to that piece.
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
  const books = useLiveQuery(() => db.readingBooks.orderBy('createdAt').toArray()) ?? [];
  const [bookId, setBookId] = useState(''),
    [number, setNumber] = useState(''),
    [saving, setSaving] = useState(false);
  const book = books.find(b => b.id === bookId) ?? books[0];
  const chosen = book?.pieces.find(p => p.number === number) ?? book?.pieces[0];
  const ready = target ? [] : pieces.filter(p => p.notes && !p.warmup);
  /** The same piece may be in the repertoire already, with its score: it gets the notes. */
  const known = (is: (key: string) => boolean) => pieces.find(p => !p.warmup && is(searchKey(p.title)));
  const use = async (title: string, composer: string, notes: BookPiece, is: (key: string) => boolean) => {
    setSaving(true);
    try {
      // Fails here, and not in the middle of the study.
      exerciseOf(notes);
      const mine = target ?? known(is);
      if (mine) await giveNotes(mine.id, notes);
      onChosen(mine?.id ?? (await addWithNotes(title, composer, notes)));
    } catch (error) {
      setSaving(false);
      notify(`Não foi possível guardar as notas. ${errorText(error)}`, 'error');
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
                  void use(piece.title, piece.composer, piece.notes, key => piece.known.test(key))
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
            <h3 id="notas-dos-livros">Dos seus livros</h3>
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
            <button
              type="button"
              className="btn"
              disabled={saving}
              onClick={() => {
                const title = `${chosen.title} (${book.title}, ${pieceNumber(chosen.number)})`;
                void use(title, book.composer ?? '', chosen, key => key === searchKey(title));
              }}
            >
              Usar esta peça
            </button>
          </section>
        )}
        <p className="hint">
          O app não lê notas de um PDF ou de uma foto. Outra peça precisa ser transcrita antes, no formato de
          livro do Compasso, e entra por Leitura, em “Adicionar livro”.
        </p>
      </div>
    </Modal>
  );
}
