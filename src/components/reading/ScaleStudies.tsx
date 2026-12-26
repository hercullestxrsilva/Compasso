import { Shuffle } from 'lucide-react';
import type { ScaleMode } from '../../domain';
import type { BookPiece } from '../../sightreading/book';
import type { PieceProgress } from '../../sightreading/model';
import {
  scaleId,
  scaleModes,
  scaleNumber,
  scaleOfNumber,
  scales,
  type Scale,
  type ScaleChoices,
} from '../../warmups/scale-book';
import {
  isMinor,
  keySide,
  keySignature,
  modeLabels,
  scaleTitle,
  signatureLabel,
  tonicName,
} from '../../warmups/scales';
import { history, recent } from './StudyPicker';

const modeName = (mode: ScaleMode) =>
  isMinor(mode) ? `Menor ${modeLabels[mode].toLowerCase()}` : modeLabels[mode];

/** The scales written by the app: the form, then the key by its signature. */
export default function ScaleStudies({
  piece,
  octaves,
  progress,
  onOpen,
}: {
  piece: BookPiece;
  octaves: ScaleChoices['octaves'];
  progress: ReadonlyMap<string, PieceProgress>;
  onOpen: (number: string) => void;
}) {
  const current = scaleOfNumber(piece.number) ?? scales[0];
  const numberOf = (scale: Scale) => scaleNumber(scaleId(scale), octaves);
  const inMode = scales.filter(s => s.mode === current.mode);
  const pickMode = (mode: ScaleMode) => {
    const list = scales.filter(s => s.mode === mode);
    onOpen(numberOf(list.find(s => s.tonic === current.tonic) ?? list[0]));
  };
  const shuffle = () => {
    // The ones played least recently are the likeliest, and never the one on screen.
    const lastAt = (scale: Scale) => progress.get(numberOf(scale))?.lastAt ?? '';
    const oldest = inMode.filter(s => s !== current).sort((a, b) => lastAt(a).localeCompare(lastAt(b)));
    const never = oldest.filter(s => !lastAt(s));
    const pool = never.length > 3 ? never : oldest.slice(0, 3);
    onOpen(numberOf(pool[Math.floor(Math.random() * pool.length)]));
  };
  return (
    <div className="study-picker">
      <div className="hand-switch warmup-modes" role="group" aria-label="Forma da escala">
        {scaleModes.map(mode => (
          <button
            key={mode}
            type="button"
            aria-pressed={mode === current.mode}
            className={mode === current.mode ? 'active' : ''}
            onClick={() => mode !== current.mode && pickMode(mode)}
          >
            {modeName(mode)}
          </button>
        ))}
      </div>
      {(
        [
          ['sharps', 'Sustenidos'],
          ['flats', 'Bemóis'],
        ] as const
      ).map(([side, label]) => (
        <div key={side} className="key-row">
          <span className="key-row-label">{label}</span>
          <div className="key-chips">
            {inMode
              .filter(s => keySide(s.tonic, s.mode) === side)
              .map(scale => {
                const { tonic, mode } = scale,
                  done = progress.get(numberOf(scale)),
                  signature = signatureLabel(keySignature(tonic, mode)),
                  on = scale === current;
                const best = done?.best === undefined ? '' : `${done.best}%`;
                return (
                  <button
                    key={tonic}
                    type="button"
                    className={`key-chip ${on ? 'active' : ''}`}
                    aria-pressed={on}
                    aria-label={[
                      scaleTitle(tonic, mode),
                      signature,
                      best && `melhor ${best}`,
                      recent(done) && 'tocada recentemente',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    onClick={() => !on && onOpen(numberOf(scale))}
                  >
                    <strong>{tonicName(tonic)}</strong>
                    <small aria-hidden="true">
                      {[keySignature(tonic, mode) ? signature : '', best].filter(Boolean).join(' · ') || '—'}
                    </small>
                    {recent(done) && <span className="key-dot" aria-hidden="true" />}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      <div className="study-picker-foot">
        <p className="hint">
          {piece.title}: {history(piece, progress.get(piece.number), 'ainda não tocada')}
        </p>
        <button type="button" className="link-btn" onClick={shuffle}>
          <Shuffle size={15} />
          Sortear
        </button>
      </div>
    </div>
  );
}
