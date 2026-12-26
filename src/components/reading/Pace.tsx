import { localDay } from '../../domain';
import { handPhrase, plural, relativeDay } from '../../practice/stats';
import type { MeasuredReading } from '../../sightreading/model';
import { comparedTo, evennessText, type Timing } from '../../sightreading/timing';

/** More than this is a story for Evolução. */
const SHOWN = 6;
const stops = (pauses = 0) => (pauses ? ` · ${plural(pauses, 'parada', 'paradas')}` : '');

/** What the app heard of the pulse, and how it compares with the time before. */
export function Pace({
  timing,
  figure,
  before,
}: {
  /** null when there was too little to measure. */
  timing: Timing | null;
  figure: string;
  /** The last time with the same hands, and with or without the metronome as now. */
  before?: MeasuredReading;
}) {
  if (!timing)
    return (
      <p className="reading-pace hint">
        Andamento não medido: houve poucas notas certas em sequência para avaliar.
      </p>
    );
  const { bpm, variation, ms, remark } = timing;
  return (
    <div className="reading-pace">
      <p>
        <strong>
          {figure} ≈ {bpm} BPM
        </strong>{' '}
        · <strong>{evennessText(variation)}</strong>: o tempo entre as notas variou {variation}% em média (
        {ms} ms).
      </p>
      {remark && <p>{remark}</p>}
      {before && (
        <p className="hint">
          Da última vez: {before.playedBpm} BPM, variação de {before.variation}%{stops(before.pauses)}. Agora
          foi {comparedTo({ ...before, bpm: before.playedBpm, pauses: before.pauses ?? 0 }, timing)}.
        </p>
      )}
    </div>
  );
}

/** The last times of a piece, to see the tempo and the evenness move. */
export function PaceHistory({
  title,
  figure,
  measured,
}: {
  title: string;
  figure: string;
  /** Newest first. */
  measured: MeasuredReading[];
}) {
  if (!measured.length) return null;
  const today = localDay();
  return (
    <section className="panel" aria-labelledby="andamentos">
      <div className="section-heading">
        <h2 id="andamentos">Andamentos guardados</h2>
        <span className="hint">{title}</span>
      </div>
      <ul className="reading-history pace-history">
        {measured.slice(0, SHOWN).map(r => (
          <li key={r.id}>
            <strong>
              {figure} ≈ {r.playedBpm}
            </strong>
            <span>
              {evennessText(r.variation)}, variação de {r.variation}%{stops(r.pauses)}
              <span className="hint">
                {' '}
                · {handPhrase[r.hands]} ·{' '}
                {{ tempo: `metrônomo em ${r.bpm}`, wait: 'no meu tempo', free: 'livre' }[r.mode]}
                {r.score !== undefined && ` · ${r.score}%`}
              </span>
            </span>
            <span className="hint">{relativeDay(r.createdAt, today)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
