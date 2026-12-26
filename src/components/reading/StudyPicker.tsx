import { Trash2 } from 'lucide-react';
import { localDay } from '../../domain';
import { plural, relativeDay } from '../../practice/stats';
import type { Book, BookPiece } from '../../sightreading/book';
import type { PieceProgress } from '../../sightreading/model';
import { figures, pieceNumber } from './BookPicker';

const DAY = 24 * 60 * 60 * 1000;
/** Played in the last two days, so the rotation of the week is easy to follow. */
export const recent = (progress?: PieceProgress) =>
  !!progress && Date.now() - Date.parse(progress.lastAt) < 2 * DAY;

/** What the metronome counts when the book gives no number. */
export const countedFigure = ({ tempo, meter }: BookPiece) =>
  figures[tempo?.figure ?? ({ 2: 'h', 4: 'q', 8: 'e' }[meter.split('/')[1]] || '')] ?? 'semicolcheia';

/** "5 vezes · última ontem · melhor 97% · seguro até 60% do andamento" */
export function history(piece: BookPiece, progress?: PieceProgress, never = 'ainda não tocado') {
  if (!progress) return never;
  const { times, lastAt, best, sureBpm } = progress;
  const parts = [plural(times, 'vez', 'vezes'), `última ${relativeDay(lastAt, localDay())}`];
  if (best !== undefined) parts.push(`melhor ${best}%`);
  if (sureBpm)
    parts.push(
      piece.tempo?.bpm
        ? `seguro até ${Math.round((100 * sureBpm) / piece.tempo.bpm)}% do andamento`
        : `seguro até ${countedFigure(piece)} = ${sureBpm}`,
    );
  return parts.join(' · ');
}

/** The studies of a technique book, as the scales of a collection: one button each. */
export default function StudyPicker({
  book,
  piece,
  problem,
  progress,
  onOpen,
  onRemove,
}: {
  book: Book;
  piece: BookPiece;
  /** Why the chosen study cannot be opened. */
  problem: string;
  progress: ReadonlyMap<string, PieceProgress>;
  onOpen: (number: string) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="study-picker">
      <div className="key-chips" role="group" aria-label="Estudos">
        {book.pieces.map(p => {
          const done = progress.get(p.number),
            on = p === piece;
          const result = done?.best === undefined ? '' : `, melhor ${done.best}%`;
          return (
            <button
              key={p.number}
              type="button"
              className={`key-chip ${on ? 'active' : ''}`}
              aria-pressed={on}
              aria-label={`Estudo ${pieceNumber(p.number)}, ${p.title}${result}${recent(done) ? ', tocado recentemente' : ''}`}
              onClick={() => !on && onOpen(p.number)}
            >
              <strong>{p.number}</strong>
              <small aria-hidden="true">
                {done ? (done.best === undefined ? '✓' : `${done.best}%`) : '—'}
              </small>
              {recent(done) && <span className="key-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {problem && (
        <p className="reading-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="study-picker-foot">
        <p className="hint">
          Estudo {pieceNumber(piece.number)}: {history(piece, progress.get(piece.number))}
        </p>
        {onRemove && (
          <button type="button" className="link-btn danger-link" onClick={onRemove}>
            <Trash2 size={15} />
            Excluir livro
          </button>
        )}
      </div>
    </div>
  );
}
