import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Ear, FileMusic, KeyboardMusic, ListChecks } from 'lucide-react';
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
  numberOf,
  type Exercise,
  type ExerciseId,
} from '../harmony/course';
import { harmonyKeys } from '../harmony/chords';
import { bookProgress } from '../sightreading/model';
import { keyName, signatureOf } from '../sightreading/music';
import { signatureLabel } from '../warmups/scales';
import { Field, onTabListKeyDown, type Notify } from './common';
import ChordBoard from './harmony/ChordBoard';
import Drill from './harmony/Drill';
import Materials from './harmony/Materials';
import SightReading from './SightReading';
import '../styles/sight-reading.css';
import '../styles/harmony.css';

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
  play: ['Tocar acordes', KeyboardMusic],
  choose: ['Perguntas', ListChecks],
  listen: ['De ouvido', Ear],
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
  const board = useMemo(() => level.board(key), [level, key]);
  const book = useMemo(
    () => (exercise.kind === 'score' ? harmonyBook(exercise, key) : null),
    [exercise, key],
  );
  const desk = useRef<HTMLDivElement>(null),
    tabs = useRef<HTMLDivElement>(null);
  const ready = !!readings;
  // On a phone the levels are a row that scrolls: the open one stays in sight.
  useEffect(() => {
    const row = tabs.current,
      open = row?.children[at] as HTMLElement | undefined;
    if (row && open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
  }, [at, ready]);
  if (!readings) return null;

  const open = (next: ExerciseId) => {
    onSelect(next, key);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Once the exercise is on the page.
    requestAnimationFrame(() =>
      desk.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }),
    );
  };
  const doneIn = (n: number) => levels[n].exercises.filter(e => isDone(progress, e.id, key)).length;
  const complete = doneIn(at) === level.exercises.length;
  const after = following(id);
  const onNext = after && (() => open(after.id));
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ACORDES E ACOMPANHAMENTO</span>
          <h1>Harmonia e jazz</h1>
          <p>Do campo harmônico à bossa, um passo de cada vez.</p>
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

      <div
        ref={tabs}
        className="harmony-levels"
        role="tablist"
        aria-label="Níveis"
        onKeyDown={onTabListKeyDown}
      >
        {levels.map(({ title, exercises }, n) => {
          const done = doneIn(n),
            on = n === at;
          return (
            <button
              key={title}
              id={`nivel-${n + 1}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="nivel-painel"
              tabIndex={on ? 0 : -1}
              className={on ? 'active' : ''}
              onClick={() => !on && onSelect(nextIn(levels[n], progress, key).id, key)}
            >
              <span className="harmony-number" aria-hidden="true">
                {done === exercises.length ? <Check size={15} /> : n + 1}
              </span>
              <span>
                <strong>
                  <span className="sr-only">Nível {n + 1}: </span>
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

      <div id="nivel-painel" role="tabpanel" aria-labelledby={`nivel-${at + 1}`} className="harmony-panel">
        <Lesson
          key={at}
          title={`Nível ${at + 1} · ${level.title}`}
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
          <div className="exercise-cards" role="group" aria-label={`Exercícios do nível ${at + 1}`}>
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
                ? `Nível ${at + 1} pronto em ${keyName(key)}. Repita em outro tom, escolhido no alto da página, ou siga para o nível ${at + 2}.`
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
        <Materials level={at + 1} />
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
