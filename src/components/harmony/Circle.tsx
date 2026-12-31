import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { circleKeys, relativeMinor } from '../../harmony/chords';
import { keyName, signatureOf, tonicOf } from '../../sightreading/music';
import { signatureLabel, tonicName } from '../../warmups/scales';

const CENTRE = 100;
const point = (radius: number, turns: number) => {
  const angle = (turns - 0.25) * 2 * Math.PI;
  return [CENTRE + radius * Math.cos(angle), CENTRE + radius * Math.sin(angle)] as const;
};
/** A slice of a ring, one twelfth wide, around the place of a key. */
function slice(at: number, inner: number, outer: number) {
  const [from, to] = [(at - 0.5) / 12, (at + 0.5) / 12];
  const [a, b, c, d] = [point(outer, from), point(outer, to), point(inner, to), point(inner, from)];
  return `M${a} A${outer} ${outer} 0 0 1 ${b} L${c} A${inner} ${inner} 0 0 0 ${d} Z`;
}
const signatureShort = (key: string) => (signatureOf(key) ? signatureLabel(signatureOf(key)) : '');

/**
 * The circle of fifths: twelve buttons, from C at the top, clockwise in fifths. It shows the keys of the lesson, or
 * asks for one of them, with or without the names.
 */
export default function Circle({
  label,
  names = true,
  minors = false,
  signatures = false,
  classOf,
  isPressed,
  isOff,
  onPick,
  children,
}: {
  label: string;
  /** Without them, each place is told by its position only. */
  names?: boolean;
  /** The ring of the relative minor keys. */
  minors?: boolean;
  signatures?: boolean;
  /** Marks of a key: a function, a right or a wrong answer. */
  classOf?: (key: string, index: number) => string;
  isPressed?: (key: string) => boolean;
  isOff?: (index: number) => boolean;
  onPick: (index: number) => void;
  /** What goes in the middle. */
  children?: ReactNode;
}) {
  return (
    <div className={`circle ${minors ? 'has-minors' : ''}`} role="group" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
        {circleKeys.map((key, i) => (
          <g key={key} className={classOf?.(key, i)}>
            <path className="circle-major" d={slice(i, 66, 99)} />
            {minors && <path className="circle-minor" d={slice(i, 42, 65)} />}
          </g>
        ))}
      </svg>
      {circleKeys.map((key, i) => {
        const [x, y] = point(82.5, i / 12),
          [mx, my] = point(53.5, i / 12);
        const short = signatureShort(key),
          marks = classOf?.(key, i) ?? '',
          wrong = marks.includes('is-wrong');
        const name = names
          ? `${keyName(key)}${signatures && short ? `, ${short}` : ''}`
          : `Posição ${i || 12} do relógio`;
        return (
          <span key={key}>
            <button
              type="button"
              className={`circle-key ${marks}`}
              style={{ left: `${x / 2}%`, top: `${y / 2}%` }}
              aria-label={wrong ? `Errada: ${name}` : name}
              aria-pressed={isPressed?.(key)}
              aria-disabled={isOff?.(i)}
              onClick={() => onPick(i)}
            >
              {wrong && <X size={15} aria-hidden="true" />}
              {names && <strong>{tonicName(key)}</strong>}
              {names && signatures && <small>{short || '0'}</small>}
            </button>
            {minors && (
              <span
                className="circle-relative"
                aria-hidden="true"
                style={{ left: `${mx / 2}%`, top: `${my / 2}%` }}
              >
                {tonicName(tonicOf(relativeMinor(key)))} m
              </span>
            )}
          </span>
        );
      })}
      {children && <div className="circle-middle">{children}</div>}
    </div>
  );
}
