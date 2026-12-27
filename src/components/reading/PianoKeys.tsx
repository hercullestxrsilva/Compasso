import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { isBlackKey, midiLabel } from '../../sightreading/music';

/** The nearest key, going `step` by `step`, where a drawing of the keyboard can start or end without half a group. */
const edge = (midi: number, step: 1 | -1, ends: readonly number[]) => {
  while (!ends.includes(midi % 12)) midi += step;
  return midi;
};

/** A touch keyboard with the octaves of the exercise. */
export default function PianoKeys({
  low,
  high,
  hint,
  label = 'Teclado na tela',
  snug = false,
  onPress,
}: {
  low: number;
  high: number;
  /** Keys pointed out by the hint button. */
  hint: ReadonlySet<number>;
  label?: string;
  /** Only the keys that are needed, to fit a small place, and not whole octaves. */
  snug?: boolean;
  onPress: (midi: number, time: number) => void;
}) {
  const from = edge(low, -1, snug ? [0, 5] : [0]),
    to = edge(high, 1, snug ? [4, 11] : [11]);
  const keys = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const whites = keys.filter(midi => !isBlackKey(midi));
  const box = useRef<HTMLDivElement>(null);
  // One stop for the Tab key; the arrows walk along the keys.
  const [focused, setFocused] = useState(low);
  const active = focused >= from && focused <= to ? focused : low;
  const move = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const next = active + step;
    if (!step || next < from || next > to) return;
    e.preventDefault();
    setFocused(next);
    box.current?.querySelector<HTMLElement>(`[data-midi="${next}"]`)?.focus();
  };
  // On a narrow screen the keys scroll: start where the exercise is.
  useEffect(() => {
    const element = box.current;
    const key = element?.querySelector<HTMLElement>(`[data-midi="${low}"]`);
    if (element && key) element.scrollLeft = key.offsetLeft - 24;
  }, [low]);
  return (
    <div className="piano-keys" ref={box} role="group" aria-label={label} onKeyDown={move}>
      <div className="piano-keys-bed" style={{ minWidth: whites.length * (snug ? 18 : 30) }}>
        {keys.map(midi => {
          const black = isBlackKey(midi);
          const before = whites.filter(white => white < midi).length;
          return (
            <button
              key={midi}
              type="button"
              data-midi={midi}
              className={`${black ? 'black' : 'white'}${hint.has(midi) ? ' hint' : ''}`}
              style={{
                left: `${((before - (black ? 0.3 : 0)) / whites.length) * 100}%`,
                width: `${((black ? 0.6 : 1) / whites.length) * 100}%`,
              }}
              aria-label={midiLabel(midi)}
              tabIndex={midi === active ? 0 : -1}
              onPointerDown={e => {
                if (e.button === 0) onPress(midi, e.timeStamp);
              }}
              onClick={e => {
                // From the keyboard or a screen reader: there was no pointer event.
                if (e.detail === 0) onPress(midi, e.timeStamp);
              }}
              onFocus={() => setFocused(midi)}
            >
              {midi % 12 === 0 && <span aria-hidden="true">{midiLabel(midi)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
