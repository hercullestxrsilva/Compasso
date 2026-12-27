import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Exercise } from '../../sightreading/generator';
import type { ExtraNote, NoteStatus } from '../../sightreading/judge';
import { midiName, pitchName } from '../../sightreading/music';
import type { ScoreLayout } from '../../sightreading/notation';
import { barNumbers } from '../../sightreading/page';

const loadNotation = () => import('../../sightreading/notation');

const shapes: Record<Exclude<NoteStatus, 'right'>, string> = {
  fixed: 'M2 2 L10 10 M10 2 L2 10',
  missed: 'M6 1.5 A4.5 4.5 0 1 0 6 10.5 A4.5 4.5 0 1 0 6 1.5 M2.5 9.5 L9.5 2.5',
  early: 'M8 2 L3 6 L8 10',
  late: 'M4 2 L9 6 L4 10',
};
/** The sign of each result: a shape as well as a colour. */
export function MarkIcon({ status, x = 0, y = 0 }: { status: NoteStatus; x?: number; y?: number }) {
  return (
    <svg
      className={`mark ${status}`}
      x={x}
      y={y}
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
    >
      <path d={status === 'right' ? 'M2 6.5 L5 9.5 L10 3' : shapes[status]} />
    </svg>
  );
}
const severity: NoteStatus[] = ['missed', 'fixed', 'late', 'early', 'right'];

export default function ScoreSheet({
  exercise,
  label,
  statuses,
  extras,
  cursor,
  covered,
  named,
  numbered = false,
  passages = [],
}: {
  exercise: Exercise;
  /** What a screen reader says about the page. */
  label: string;
  statuses: ReadonlyMap<string, NoteStatus>;
  /** Shown with the signs, once the reading is over. */
  extras: readonly ExtraNote[] | null;
  /** Current instant, in sixteenths. */
  cursor: number | null;
  /** Hides the score up to this instant, so the eyes have to go ahead. */
  covered: number | null;
  /** Writes the names of all notes, or of these ones. */
  named: 'all' | ReadonlySet<string> | null;
  /** Writes the number of the first bar of each line, as the printed scores do. */
  numbered?: boolean;
  /** Bars set apart to be practised by themselves. */
  passages?: readonly { from: number; to: number }[];
}) {
  const box = useRef<HTMLDivElement>(null),
    host = useRef<HTMLDivElement>(null),
    line = useRef<SVGRectElement>(null);
  const [width, setWidth] = useState(0);
  const [drawing, setDrawing] = useState<{
    exercise: Exercise;
    layout: ScoreLayout;
    positionAt: Awaited<ReturnType<typeof loadNotation>>['positionAt'];
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setWidth(Math.floor(element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let current = true;
    void (async () => {
      try {
        const { drawScore, fontsReady, positionAt } = await loadNotation();
        await fontsReady();
        if (!current || !host.current) return;
        const layout = drawScore(host.current, exercise, width);
        setDrawing({ exercise, layout, positionAt });
        setFailed(false);
      } catch (error) {
        console.error(error);
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
    };
  }, [exercise, width]);

  // While a new exercise is being drawn, the marks of the previous one do not belong to the page.
  const shown = drawing?.exercise === exercise ? drawing : null;
  const layout = shown?.layout;
  useLayoutEffect(() => {
    if (!layout) return;
    for (const [id, { element }] of layout.heads) {
      const status = statuses.get(id);
      if (status) element?.setAttribute('data-status', status);
      else element?.removeAttribute('data-status');
    }
  }, [layout, statuses]);

  const at = shown && cursor !== null ? shown.positionAt(shown.layout, cursor) : null;
  const system = at?.system;
  useEffect(() => {
    const element = line.current;
    if (system === undefined || !element) return;
    const { top, bottom } = element.getBoundingClientRect();
    // Below the sticky bar and above the edge of the window; the current line is always in view.
    if (top >= 110 && bottom <= innerHeight - 40) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }, [system]);

  const signs = useMemo(() => {
    if (!layout || !extras) return [];
    return [...layout.figures].flatMap(([index, figure]) => {
      const found = exercise.events[index].pitches.map((_, p) => statuses.get(`${index}.${p}`));
      const status = severity.find(s => found.includes(s));
      return status && status !== 'right' ? [{ index, status, ...figure }] : [];
    });
  }, [layout, extras, exercise, statuses]);

  const numbers = useMemo(() => barNumbers(exercise), [exercise]);
  const scale = layout?.scale ?? 1;
  const nameLines = (index: number) =>
    exercise.events[index].tied
      ? []
      : exercise.events[index].pitches
          .filter((pitch, p) => !pitch.held && (named === 'all' || named?.has(`${index}.${p}`)))
          .map(pitchName)
          .reverse();
  /** Labels go above the right hand and below the left; with two parts on a staff, on the side of each one. */
  const isAbove = (index: number) => {
    const { hand, part } = exercise.events[index];
    return part ? part === 'upper' : hand === 'right';
  };
  /** First line that is free for a label: outside the staves, or beside the figure when that is between them. */
  const outside = (index: number) => {
    const figure = layout!.figures.get(index)!,
      { top, bottom } = layout!.systems[figure.system];
    if (isAbove(index)) return figure.hand === 'right' ? Math.min(top - 8, figure.top - 7) : figure.top - 7;
    return figure.hand === 'left' ? Math.max(bottom + 17, figure.bottom + 16) : figure.bottom + 16;
  };
  const extraNames = useMemo(() => {
    if (!shown || !extras) return [];
    const groups: { x: number; system: number; names: string[] }[] = [];
    for (const { midi, tick } of extras) {
      const place = shown.positionAt(shown.layout, tick),
        name = midiName(midi);
      const near = groups.find(g => g.system === place.system && Math.abs(g.x - place.x) < 26);
      if (!near) groups.push({ x: place.x, system: place.system, names: [name] });
      else if (!near.names.includes(name)) near.names.push(name);
    }
    return groups;
  }, [shown, extras]);

  return (
    <div className="reading-paper" ref={box} role="img" aria-label={label} data-drawn={!!layout}>
      <div ref={host} className="reading-score" />
      {failed && <p className="reading-failed">Não foi possível desenhar a partitura. Reabra a tela.</p>}
      {layout && (
        <svg className="reading-overlay" width={layout.width} height={layout.height} aria-hidden="true">
          {shown &&
            layout.bars.map(({ system, x, end }, i) => {
              const { top, bottom } = layout.systems[system],
                bar = numbers[i];
              const marked = passages.some(p => bar >= p.from && bar <= p.to),
                first = layout.bars[i - 1]?.system !== system,
                opens = marked && numbers[i - 1] !== bar && passages.some(p => p.from === bar);
              return (
                <g key={i}>
                  {marked && (
                    <rect
                      className="reading-passage"
                      x={x}
                      y={top - 9 * scale}
                      width={end - x}
                      height={bottom - top + 18 * scale}
                    />
                  )}
                  {numbered && first && (
                    // Beside the "1." or "2." of an ending that opens the line.
                    <text
                      className="bar-number"
                      x={x + (exercise.printed?.measures[i].ending ? 34 * scale : 3)}
                      y={top - 14 * scale}
                    >
                      {bar}
                    </text>
                  )}
                  {/* Between the staves of the piano, where there is room. */}
                  {opens && exercise.hands.length > 1 && (
                    <text className="bar-number passage" x={x + 6} y={(top + bottom) / 2 + 4}>
                      c. {bar}
                    </text>
                  )}
                </g>
              );
            })}
          {at && (
            <rect
              ref={line}
              className={covered === null ? 'reading-cursor' : 'reading-cursor hidden'}
              x={at.x - 13 * scale}
              y={layout.systems[at.system].top - 12 * scale}
              width={26 * scale}
              height={layout.systems[at.system].bottom - layout.systems[at.system].top + 24 * scale}
              rx={5}
            />
          )}
          {shown &&
            covered !== null &&
            layout.bars.map((bar, i) => {
              const place = shown.positionAt(layout, covered);
              const first = layout.bars.findIndex(b => b.system === place.system);
              if (bar.system > place.system || (bar.system === place.system && bar.x > place.x)) return null;
              const from = i === first ? bar.noteX - 4 : bar.x;
              const to = bar.system < place.system ? bar.end : Math.min(bar.end, place.x - 11 * scale);
              const { from: above, to: below } = layout.systems[bar.system];
              return (
                <rect
                  key={i}
                  className="reading-cover"
                  x={from}
                  y={above + 2 * scale}
                  // One pixel over the next one, so no seam shows between them.
                  width={Math.max(0, to - from + 1)}
                  height={below - above - 10 * scale}
                />
              );
            })}
          {[...layout.figures].map(([index, { x }]) => {
            const names = nameLines(index),
              finger = exercise.events[index].finger;
            const lines = names.length ? names : finger ? [String(finger)] : [];
            const y = outside(index);
            return lines.map((text, i) => (
              <text
                key={`${index}.${i}`}
                className={names.length ? 'note-name' : 'finger'}
                x={x}
                y={isAbove(index) ? y - (lines.length - 1 - i) * 12 : y + i * 12}
              >
                {text}
              </text>
            ));
          })}
          {signs.map(({ index, status, x }) => {
            const lines = nameLines(index).length || (exercise.events[index].finger ? 1 : 0);
            const y = outside(index);
            return (
              <MarkIcon
                key={index}
                status={status}
                x={x - 6}
                y={isAbove(index) ? y - lines * 12 - 11 : y + lines * 12 - 9}
              />
            );
          })}
          {extraNames.map(({ x, system: row, names }) => (
            <text key={`${row}.${x}`} className="extra-name" x={x} y={layout.systems[row].to - 5 * scale}>
              {names.slice(0, 2).join(' ')}
              {names.length > 2 && '…'}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
