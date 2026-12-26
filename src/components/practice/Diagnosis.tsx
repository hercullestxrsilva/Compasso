import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { rangeNumber, rangeTitle, type PiecePlan } from '../../practice/piece-study';
import { FIRM, passagesOf, scoreIn, type BarReport, type Passage } from '../../sightreading/diagnosis';

/** After the whole piece: how each bar went, and the passages to practise one at a time. */
export default function Diagnosis({
  report,
  passages,
  plan,
  onOpen,
}: {
  report: BarReport[];
  passages: Passage[];
  /** What was being practised until now, to see what it changed. */
  plan: PiecePlan;
  onOpen: (number: string) => void;
}) {
  const perBar = report.map(bar => bar.score);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The hands are still on the piano: the result comes into view by itself. At once, because the passages that
    // appear above it a moment later would stop a smooth scroll half way.
    box.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, []);
  const reached = perBar.reduce<number>((last, score, i) => (score === null ? last : i), -1);
  const changes = plan.passages.flatMap(p => {
    const after = scoreIn(perBar, p);
    return p.before === null || after === null ? [] : [{ ...p, before: p.before, after }];
  });
  return (
    <div className="diagnosis" ref={box}>
      <section aria-labelledby="compassos-da-peca">
        <h3 id="compassos-da-peca">Compasso por compasso</h3>
        <ol className="bar-map">
          {report.map(({ bar, score }) => (
            <li
              key={bar}
              className={score === null ? 'unplayed' : score < FIRM ? 'weak' : ''}
              title={`Compasso ${bar}: ${score === null ? 'não tocado' : `${score}%`}`}
            >
              <span className="bar-map-meter" aria-hidden="true">
                <i style={{ height: `${score ?? 0}%` }} />
              </span>
              <span aria-hidden="true">{bar}</span>
              <span className="sr-only">
                Compasso {bar}: {score === null ? 'não tocado' : `${score}%`}
              </span>
            </li>
          ))}
        </ol>
        {reached < perBar.length - 1 && (
          <p className="hint">
            Você tocou até o compasso {report[reached]?.bar}. O resultado conta só o que foi tocado.
          </p>
        )}
        {changes.length > 0 && (
          <ul className="passage-changes">
            {changes.map(({ number, from, to, before, after }) => (
              <li key={number}>
                {rangeTitle({ from, to })}: {before}% antes, <strong>{after}% agora</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="trechos-separados">
        <h3 id="trechos-separados">Onde concentrar o estudo</h3>
        {passages.length ? (
          <ol className="passage-list">
            {passages.map(passage => {
              const score = scoreIn(perBar, passage);
              return (
                <li key={rangeNumber(passage)}>
                  <div>
                    <strong>{rangeTitle(passage)}</strong>
                    {score !== null && <span className="passage-score">{score}%</span>}
                    <p className="hint">{passage.why}</p>
                  </div>
                  <button
                    type="button"
                    className="btn small secondary"
                    aria-label={`Praticar ${rangeTitle(passage).toLowerCase()}`}
                    onClick={() => onOpen(rangeNumber(passage))}
                  >
                    <Play size={15} />
                    Praticar
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="hint">
            Nenhum compasso ficou para trás. Suba um pouco o andamento ou escolha outra peça.
          </p>
        )}
      </section>
    </div>
  );
}

/** Without MIDI, the student says where it was hard; the app joins the bars into passages. */
export function BarPicker({ bars, onDone }: { bars: number[]; onDone: (passages: Passage[]) => void }) {
  const [hard, setHard] = useState<ReadonlySet<number>>(new Set()),
    [saved, setSaved] = useState(false);
  const toggle = (bar: number) => {
    const next = new Set(hard);
    if (!next.delete(bar)) next.add(bar);
    setHard(next);
  };
  return (
    <div className="diagnosis">
      <section aria-labelledby="onde-travou">
        <h3 id="onde-travou">Em que compassos você travou?</h3>
        <div className="bar-picker" role="group" aria-label="Compassos difíceis">
          {bars.map(bar => (
            <button
              key={bar}
              type="button"
              aria-pressed={hard.has(bar)}
              aria-label={`Compasso ${bar}`}
              className={hard.has(bar) ? 'active' : ''}
              disabled={saved}
              onClick={() => toggle(bar)}
            >
              {bar}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn"
          disabled={saved}
          onClick={() => {
            setSaved(true);
            onDone(
              passagesOf(
                bars.map(bar => ({ ...blank, bar, score: hard.has(bar) ? 0 : 100 })),
                bars.length,
              ).map(({ from, to }) => ({ from, to, why: 'marcado por você' })),
            );
          }}
        >
          {hard.size ? 'Separar trechos' : 'Nenhum, foi tudo bem'}
        </button>
      </section>
    </div>
  );
}
const blank = {
  notes: 1,
  missed: 0,
  wrong: 0,
  swapped: 0,
  fixed: 0,
  offBeat: 0,
  extra: 0,
  stops: 0,
  slower: 0,
  hands: { right: 0, left: 0 },
};
