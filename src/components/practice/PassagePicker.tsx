import { localDay } from '../../domain';
import { TIMES, WHOLE, type PiecePlan } from '../../practice/piece-study';
import { plural, relativeDay } from '../../practice/stats';
import type { BookPiece } from '../../sightreading/book';
import { readingScore, SURE, type PieceProgress } from '../../sightreading/model';

/** "2 de 3", as dots; the text goes with them for whoever does not see them. */
function Times({ done }: { done: number }) {
  return (
    <span className="passage-times" aria-hidden="true">
      {Array.from({ length: TIMES }, (_, i) => (
        <i key={i} className={i < done ? 'on' : ''} />
      ))}
    </span>
  );
}

/** The whole piece and its passages: one button each, the hardest first. */
export default function PassagePicker({
  plan: { run, passages },
  piece,
  problem,
  progress,
  onOpen,
  onNotes,
}: {
  plan: PiecePlan;
  /** What is on the desk. */
  piece: BookPiece;
  problem: string;
  progress: ReadonlyMap<string, PieceProgress>;
  onOpen: (number: string) => void;
  /** Other notes for the piece. */
  onNotes: () => void;
}) {
  const score = run && readingScore(run),
    ready = passages.filter(p => p.ready).length;
  const current = passages.find(p => p.number === piece.number),
    best = progress.get(piece.number)?.best;
  const chip = (number: string, on: boolean, label: string, children: React.ReactNode) => (
    <button
      key={number}
      type="button"
      className={`key-chip passage-chip ${on ? 'active' : ''}`}
      aria-pressed={on}
      aria-label={label}
      onClick={() => !on && onOpen(number)}
    >
      {children}
    </button>
  );
  const isWhole = piece.number === WHOLE;
  return (
    <div className="study-picker passage-picker">
      <div className="passage-chips" role="group" aria-label="O que tocar">
        {chip(
          WHOLE,
          isWhole,
          `Peça inteira${score === undefined ? '' : `, última vez ${score}%`}`,
          <>
            <strong>Peça inteira</strong>
            <small aria-hidden="true">
              {score === undefined ? (run ? '✓' : 'ainda não tocada') : `${score}%`}
            </small>
          </>,
        )}
        {passages.map(p =>
          chip(
            p.number,
            p === current,
            `Compassos ${p.number.replace('-', ' a ')}, ${p.ready ? 'pronto' : `${p.streak} de ${TIMES} vezes seguidas`}`,
            <>
              <strong>c. {p.number.replace('-', '–')}</strong>
              {p.ready ? <small aria-hidden="true">pronto</small> : <Times done={p.streak} />}
            </>,
          ),
        )}
        {!isWhole &&
          !current &&
          chip(
            piece.number,
            true,
            piece.title,
            <>
              <strong>c. {piece.number.replace('-', '–')}</strong>
              <small aria-hidden="true">{best === undefined ? '—' : `${best}%`}</small>
            </>,
          )}
      </div>
      {problem && (
        <p className="reading-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="study-picker-foot">
        <p className="hint">
          {isWhole
            ? !run
              ? 'Toque a peça inteira uma vez. O app marca os compassos em que você errou, parou ou foi mais devagar e separa cada parte para treinar.'
              : passages.length
                ? `Última vez inteira: ${relativeDay(run.createdAt, localDay())}. ${plural(passages.length, 'trecho separado', 'trechos separados')}, ${ready ? `${ready} já ${ready === 1 ? 'pronto' : 'prontos'}` : 'do mais difícil ao mais fácil'}.`
                : `Última vez inteira: ${relativeDay(run.createdAt, localDay())}. Nenhum compasso ficou para trás.`
            : current
              ? [
                  current.why && `Na peça inteira: ${current.why}.`,
                  current.ready
                    ? 'Trecho pronto.'
                    : `Fica pronto com ${TIMES} vezes seguidas de ${SURE}% ou mais, com as duas mãos.`,
                ]
                  .filter(Boolean)
                  .join(' ')
              : 'Trecho marcado por você.'}
        </p>
        <button type="button" className="link-btn" onClick={onNotes}>
          Trocar as notas
        </button>
      </div>
    </div>
  );
}
