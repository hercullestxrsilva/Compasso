import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  CircleDot,
  Ear,
  FileMusic,
  KeyboardMusic,
  ListChecks,
  AudioLines,
  RotateCcw,
} from 'lucide-react';
import { db } from '../db';
import {
  exerciseById,
  exercises,
  following,
  harmonyBook,
  HARMONY_BOOK,
  isDone,
  isHarmonyKey,
  levelOf,
  levels,
  nextIn,
  numberIn,
  numberOf,
  placeOfNumber,
  tracks,
  type Exercise,
  type ExerciseId,
} from '../harmony/course';
import { harmonyKeys } from '../harmony/chords';
import { dueReviews } from '../harmony/review';
import { bookProgress } from '../sightreading/model';
import { keyName, signatureOf } from '../sightreading/music';
import { signatureLabel } from '../warmups/scales';
import { Field, onTabListKeyDown, type Notify } from './common';
import ChordBoard from './harmony/ChordBoard';
import CircleBoard from './harmony/CircleBoard';
import Drill from './harmony/Drill';
import Materials from './harmony/Materials';
import SightReading from './SightReading';
import '../styles/sight-reading.css';
import '../styles/harmony.css';

/** Reviews offered at a time: a short list gets done. */
const REVIEWS = 3;
const PLACE_KEY = 'compasso:harmony-last';
/** Where the student stopped, for the menu, that opens without an address. */
function lastPlace(): { study?: string; key?: string } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PLACE_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}
const kinds: Record<Exercise['kind'], readonly [name: string, Icon: typeof Ear]> = {
  score: ['Partitura', FileMusic],
  play: ['Tocar no piano', KeyboardMusic],
  choose: ['Perguntas', ListChecks],
  listen: ['De ouvido', Ear],
  echo: ['Tocar de ouvido', AudioLines],
  circle: ['No círculo', CircleDot],
};

/** Harmony and jazz for the piano, by levels: ideas, chords to see and hear, and exercises in any key. */
export default function Harmony({
  exerciseId,
  keyId,
  onSelect,
  notify,
}: {
  exerciseId?: string;
  keyId?: string;
  onSelect: (exercise: string, key: string) => void;
  notify: Notify;
}) {
  const [last] = useState(lastPlace);
  const key = isHarmonyKey(keyId) ? keyId : isHarmonyKey(last.key) ? last.key : 'C';
  const exercise = exerciseById(exerciseId) ?? exerciseById(last.study) ?? exercises[0];
  const { id } = exercise,
    at = levelOf(id),
    level = levels[at];
  useEffect(() => {
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify({ study: id, key }));
    } catch {
      /* Blocked storage: the menu opens at the first exercise. */
    }
  }, [id, key]);

  const readings = useLiveQuery(() => db.readings.filter(r => r.book === HARMONY_BOOK).toArray());
  const progress = useMemo(() => bookProgress(readings ?? [], HARMONY_BOOK), [readings]);
  const reviews = useMemo(
    () =>
      dueReviews(readings ?? [], HARMONY_BOOK).flatMap(({ piece }) => {
        const place = placeOfNumber(piece);
        return place ? [{ piece, ...place }] : [];
      }),
    [readings],
  );
  const board = useMemo(() => level.board(key), [level, key]);
  const book = useMemo(
    () => (exercise.kind === 'score' ? harmonyBook(exercise, key) : null),
    [exercise, key],
  );
  const desk = useRef<HTMLDivElement>(null),
    tabs = useRef<HTMLDivElement>(null),
    paths = useRef<HTMLDivElement>(null);
  const ready = !!readings;
  const number = numberIn(at);
  // On a phone the tracks and the levels are rows that scroll: the open ones stay in sight.
  useEffect(() => {
    for (const row of [paths.current, tabs.current]) {
      const open = row?.querySelector<HTMLElement>(':scope > .active');
      if (row && open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
    }
  }, [at, number, ready]);
  if (!readings) return null;

  const open = (next: ExerciseId, nextKey = key) => {
    onSelect(next, nextKey);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Once the exercise is on the page.
    requestAnimationFrame(() =>
      desk.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }),
    );
  };
  const doneIn = (n: number) => levels[n].exercises.filter(e => isDone(progress, e.id, key)).length;
  const mine = levels.flatMap((l, n) => (l.track === level.track ? [n] : []));
  const trackName = tracks.find(([track]) => track === level.track)![1];
  const doneInKey = (k: string) => exercises.filter(e => isDone(progress, e.id, k)).length;
  /** Where a track opens: its first level that is not complete. */
  const enter = (track: string) => {
    const own = levels.flatMap((l, n) => (l.track === track ? [n] : []));
    const n = own.find(n => doneIn(n) < levels[n].exercises.length) ?? own[0];
    onSelect(nextIn(levels[n], progress, key).id, key);
  };
  const complete = doneIn(at) === level.exercises.length;
  const after = following(id);
  const onNext = after && (() => open(after.id));
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TEORIA, OUVIDO E TECLADO</span>
          <h1>Harmonia e jazz</h1>
          <p>Das primeiras notas à improvisação, um passo de cada vez.</p>
        </div>
        <Field label="Tom">
          <select value={key} onChange={e => onSelect(id, e.target.value)}>
            {harmonyKeys.map(k => (
              <option key={k} value={k}>
                {keyName(k)} ({signatureLabel(signatureOf(k))})
              </option>
            ))}
          </select>
        </Field>
      </div>

      {reviews.length > 0 && (
        <section className="panel harmony-review" aria-labelledby="harmonia-rever">
          <h2 id="harmonia-rever">
            <RotateCcw size={16} aria-hidden="true" /> Para rever hoje
          </h2>
          <div>
            {reviews.slice(0, REVIEWS).map(({ piece, exercise: e, key: k }) => (
              <button key={piece} type="button" className="btn secondary" onClick={() => open(e.id, k)}>
                {e.title} · {keyName(k)}
              </button>
            ))}
            {reviews.length > REVIEWS && <span className="hint">e mais {reviews.length - REVIEWS}</span>}
          </div>
        </section>
      )}

      <div ref={paths} className="harmony-tracks" role="group" aria-label="Trilhas">
        {tracks.map(([track, name]) => (
          <button
            key={track}
            type="button"
            className={track === level.track ? 'active' : ''}
            aria-pressed={track === level.track}
            onClick={() => track !== level.track && enter(track)}
          >
            {name}
          </button>
        ))}
      </div>

      <div
        ref={tabs}
        className="harmony-levels"
        role="tablist"
        aria-label={`Níveis: ${trackName}`}
        onKeyDown={onTabListKeyDown}
      >
        {mine.map((n, i) => {
          const { title, exercises } = levels[n];
          const done = doneIn(n),
            on = n === at;
          return (
            <button
              key={title}
              id={`nivel-${i + 1}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="nivel-painel"
              tabIndex={on ? 0 : -1}
              className={on ? 'active' : ''}
              onClick={() => !on && onSelect(nextIn(levels[n], progress, key).id, key)}
            >
              <span className="harmony-number" aria-hidden="true">
                {done === exercises.length ? <Check size={15} /> : i + 1}
              </span>
              <span>
                <strong>
                  <span className="sr-only">Nível {i + 1}: </span>
                  {title}
                </strong>
                <small>
                  {done} de {exercises.length}
                </small>
              </span>
            </button>
          );
        })}
      </div>

      <div id="nivel-painel" role="tabpanel" aria-labelledby={`nivel-${number}`} className="harmony-panel">
        {level.circle && (
          <section className="panel" aria-label="Círculo das quintas">
            <CircleBoard key={key} musicKey={key} doneIn={doneInKey} onKey={k => onSelect(id, k)} />
          </section>
        )}
        <Lesson
          key={at}
          title={`Nível ${number} · ${level.title}`}
          goal={level.goal}
          ideas={level.ideas(key)}
          started={level.exercises.some(e => progress.has(numberOf(e.id, key)))}
        >
          <ChordBoard key={key} groups={board} />
        </Lesson>

        <section className="panel harmony-exercises" aria-labelledby="harmonia-exercicios">
          <div className="section-heading">
            <h2 id="harmonia-exercicios">Exercícios</h2>
            <span className="hint">
              {doneIn(at)} de {level.exercises.length} com 90% ou mais em {keyName(key)}
            </span>
          </div>
          <div className="exercise-cards" role="group" aria-label={`Exercícios do nível ${number}`}>
            {level.exercises.map(e => {
              const [name, Icon] = kinds[e.kind],
                best = progress.get(numberOf(e.id, key))?.best,
                on = e.id === id;
              return (
                <button
                  key={e.id}
                  type="button"
                  className={`exercise-card ${on ? 'active' : ''}`}
                  aria-pressed={on}
                  onClick={() => open(e.id)}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>
                    <strong>{e.title}</strong>
                    <small>
                      {name}
                      {best !== undefined && ` · melhor ${best}%`}
                    </small>
                  </span>
                  {isDone(progress, e.id, key) && <Check size={16} aria-label="feito" />}
                </button>
              );
            })}
          </div>
          {complete && (
            <p className="harmony-complete">
              <Check size={17} aria-hidden="true" />
              {at + 1 < levels.length
                ? `“${level.title}” pronto em ${keyName(key)}. Repita em outro tom, escolhido no alto da página, ou siga para “${levels[at + 1].title}”.`
                : `Último nível pronto em ${keyName(key)}. Escolha outro tom no alto da página e volte aos exercícios que mais gostou.`}
            </p>
          )}
        </section>

        <div ref={desk} className="harmony-desk">
          {book ? (
            <SightReading
              study={{ book, onOpen: () => {}, harmony: { how: exercise.how, onNext } }}
              notify={notify}
            />
          ) : (
            exercise.kind !== 'score' && (
              <Drill
                key={numberOf(id, key)}
                exercise={exercise}
                musicKey={key}
                times={progress.get(numberOf(id, key))?.times ?? 0}
                onNext={onNext}
                notify={notify}
              />
            )
          )}
        </div>
        <Materials level={level.id} />
      </div>
    </>
  );
}

/** What the level is about; closed when the student already started it, so the exercises come first. */
function Lesson({
  title,
  goal,
  ideas,
  started,
  children,
}: {
  title: string;
  goal: string;
  ideas: readonly (readonly [name: string, text: string])[];
  started: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(!started);
  return (
    <details className="panel harmony-lesson" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <h2>{title}</h2>
        <span>{goal}</span>
      </summary>
      <div className="harmony-lesson-body">
        <dl>
          {ideas.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </details>
  );
}
