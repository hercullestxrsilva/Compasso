import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  Lightbulb,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { setActivity } from '../../activity';
import { HARMONY_BOOK, numberOf, type DrillExercise } from '../../harmony/course';
import { questionsOf } from '../../harmony/drills';
import { ChordJudge, KEYBOARD, LineJudge, onKeyboard, reviewOf, type Question } from '../../harmony/kit';
import { exerciseOf } from '../../sightreading/book';
import { newSeed } from '../../sightreading/generator';
import { connectMidi, onMidiNote, reconnectMidi, useMidi } from '../../sightreading/midi';
import { keyName, midiName, midiOf, pitchName } from '../../sightreading/music';
import { onlyHand } from '../../sightreading/page';
import { savePrefs, startPrefs, type ReadingPrefs } from '../../sightreading/prefs';
import { recordReading } from '../../sightreading/store';
import { errorText, type Notify } from '../common';
import Choice from '../reading/Choice';
import MidiPanel from '../reading/MidiPanel';
import PianoKeys from '../reading/PianoKeys';
import ScoreSheet from '../reading/ScoreSheet';
import Circle from './Circle';
import { useSound } from './useSound';

/** A pause longer than this in a question is not study time. */
const IDLE_SECONDS = 30;
/** How long the answer stays on screen: a chord played right, an option chosen right, or after a mistake. */
const NEXT_MS = 1100,
  CHOSEN_MS = 2000,
  READ_MS = 3500;
const list = new Intl.ListFormat('pt-BR');
const noStatuses = new Map();
const noKeys: ReadonlySet<number> = new Set();

interface Run {
  startedAt: string;
  seconds: number;
  last: number;
}
/** What happened so far in the question on screen. */
interface Turn {
  judge: ChordJudge | LineJudge | null;
  /** A wrong key, a wrong option or a hint: the answer no longer counts as right at once. */
  helped: boolean;
  /** Options already tried. */
  tried: number[];
  /** The answer is on screen, for the student to compare. */
  revealed: boolean;
  over: boolean;
  hint: ReadonlySet<number>;
  message: string;
}
const turnOf = (question: Question): Turn => ({
  judge:
    question.kind === 'play'
      ? new ChordJudge(question.answers)
      : question.kind === 'notes'
        ? new LineJudge(question.notes)
        : null,
  helped: false,
  tried: [],
  revealed: false,
  over: false,
  hint: noKeys,
  message: '',
});

/** Seconds of each chord of a question: one alone lasts longer. */
const paceOf = ({ sound = [], pace }: Question) => pace ?? (sound.length > 1 ? 0.6 : 1.6);

/** A round of quick questions: chords and notes to play, or options to choose, by eye or by ear. */
export default function Drill({
  exercise,
  musicKey,
  times,
  onNext,
  notify,
}: {
  exercise: DrillExercise;
  musicKey: string;
  /** Rounds already played in this key. */
  times: number;
  onNext?: () => void;
  notify: Notify;
}) {
  const [prefs, setPrefs] = useState(() => startPrefs('compasso.harmony'));
  const [seed, setSeed] = useState(newSeed);
  const questions = useMemo(() => questionsOf(exercise.id, musicKey, seed), [exercise.id, musicKey, seed]);
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready'),
    [index, setIndex] = useState(0),
    [turn, setTurn] = useState(() => turnOf(questions[0])),
    [results, setResults] = useState<boolean[]>([]),
    [pace, setPace] = useState(0),
    [message, setMessage] = useState('');
  const midi = useMidi();
  const { play, silence } = useSound();
  const run = useRef<Run | null>(null),
    timer = useRef(0),
    stage = useRef<HTMLElement>(null);
  const question = questions[index];
  const plays = exercise.kind === 'play' || exercise.kind === 'echo',
    input = plays ? prefs.input : 'screen';
  const melody = useMemo(
    () =>
      question.kind === 'choose' && question.melody ? onlyHand(exerciseOf(question.melody), 'right') : null,
    [question],
  );

  const record = (result?: Parameters<typeof recordReading>[3]) => {
    const current = run.current;
    run.current = null;
    if (!current) return 0;
    const seconds = current.seconds + Math.min(IDLE_SECONDS, (performance.now() - current.last) / 1000);
    recordReading(seconds, current.startedAt, 'both', result, 'Harmonia e jazz').catch(error =>
      notify(`Não foi possível guardar o resultado. ${errorText(error)}`, 'error'),
    );
    return seconds;
  };
  const touch = () => {
    const current = run.current;
    if (!current) return;
    current.seconds += Math.min(IDLE_SECONDS, (performance.now() - current.last) / 1000);
    current.last = performance.now();
  };
  const open = (at: number, from = questions) => {
    clearTimeout(timer.current);
    setIndex(at);
    setTurn(turnOf(from[at]));
    const next = from[at];
    if (next.sound) play(next.sound, paceOf(next));
    else silence();
  };
  const start = async () => {
    if (input === 'midi') {
      const { state, inputs } = midi.state === 'ready' ? midi : await connectMidi();
      if (state !== 'ready' || !inputs.length) {
        setMessage('Nenhum piano conectado. Ligue o cabo USB ou escolha outra forma de conferir.');
        return;
      }
    }
    // Another round asks other questions.
    const fresh = phase === 'done' ? newSeed() : seed;
    setSeed(fresh);
    setMessage('');
    setResults([]);
    run.current = { startedAt: new Date().toISOString(), seconds: 0, last: performance.now() };
    setPhase('running');
    open(0, questionsOf(exercise.id, musicKey, fresh));
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  };
  /** Ends early: the time counts, the result does not. */
  const stop = () => {
    clearTimeout(timer.current);
    silence();
    record();
    setPhase('ready');
    setIndex(0);
    setTurn(turnOf(questions[0]));
  };
  const advance = (answers: boolean[]) => {
    if (index + 1 < questions.length) return open(index + 1);
    clearTimeout(timer.current);
    const total = questions.length,
      right = answers.filter(Boolean).length;
    const seconds = record({
      use: 'harmony',
      book: HARMONY_BOOK,
      piece: numberOf(exercise.id, musicKey),
      title: `${exercise.title} · ${keyName(musicKey)}`,
      meter: '4/4',
      bars: total,
      hands: 'both',
      mode: 'wait',
      input,
      attempt: times + 1,
      score: Math.round((100 * right) / total),
      total,
      right,
      fixed: total - right,
    });
    setPace(seconds / total);
    setPhase('done');
  };
  /** The question is answered: the explanation stays for a moment, longer after a mistake. */
  const close = (last: Turn) => {
    touch();
    setTurn({ ...last, over: true, message: '' });
    const answers = [...results, !last.helped];
    setResults(answers);
    clearTimeout(timer.current);
    // After a wrong option the student goes on when ready; at the piano, the hands are busy.
    if (last.helped && !plays) return;
    timer.current = window.setTimeout(
      () => latest.current.advance(answers),
      last.helped ? READ_MS : plays ? NEXT_MS : CHOSEN_MS,
    );
  };

  const press = (key: number) => {
    const { judge } = turn;
    if (phase !== 'running' || !judge || turn.over || input === 'self') return;
    const answer = judge.press(key);
    if (answer === 'ignored') return;
    touch();
    const next: Turn = {
      ...turn,
      // Several keys may arrive before the screen is drawn again: the judge remembers all of them.
      helped: turn.helped || judge.wrong > 0,
      // A hint shows what is still missing.
      hint: turn.hint.size ? new Set(judge.missing.map(midiOf)) : noKeys,
      message:
        answer !== 'wrong'
          ? ''
          : question.kind === 'notes'
            ? `${midiName(key)} não é a próxima nota. Tente outra.`
            : `${midiName(key)} não faz parte deste acorde. Tente outra nota.`,
    };
    if (judge.done) close(next);
    else setTurn(next);
  };
  const hint = () => {
    const { judge } = turn;
    if (!judge || turn.over) return;
    touch();
    setTurn({
      ...turn,
      helped: true,
      hint: new Set(judge.missing.map(midiOf)),
      message: `Dica: ${list.format(judge.missing.map(pitchName))}.`,
    });
  };
  const choose = (option: number) => {
    if (question.kind !== 'choose' || turn.over || turn.tried.includes(option)) return;
    if (option === question.answer) return close(turn);
    touch();
    setTurn({ ...turn, helped: true, tried: [...turn.tried, option], message: 'Ainda não. Tente outra.' });
  };

  // Timers, the MIDI listener and the clean-up always see the current render.
  const latest = useRef({ press, stop, advance, record });
  useEffect(() => {
    latest.current = { press, stop, advance, record };
  });
  const byMidi = input === 'midi';
  useEffect(() => {
    if (!byMidi) return;
    void reconnectMidi();
    return onMidiNote(key => latest.current.press(key));
  }, [byMidi]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      latest.current.record();
      setActivity('harmony', null);
    },
    [],
  );
  const running = phase === 'running';
  useEffect(() => {
    setActivity(
      'harmony',
      running
        ? {
            kind: 'practice',
            timerOnly: true,
            label: `Harmonia · ${exercise.title}`,
            stop: () => latest.current.stop(),
          }
        : null,
    );
  }, [running, exercise.title]);

  const change = (input: ReadingPrefs['input']) => {
    const next = { ...prefs, input };
    setPrefs(next);
    savePrefs('compasso.harmony', next);
    setMessage('');
  };

  const right = results.filter(Boolean).length;
  const review = reviewOf(questions, results);
  const heldNames = turn.judge?.names ?? [];
  const played = turn.judge instanceof ChordJudge ? turn.judge.done : null;
  const answerKeys = useMemo(
    () =>
      question.kind === 'play'
        ? new Set(onKeyboard(played ?? question.answers[0]).map(midiOf))
        : question.kind === 'notes'
          ? new Set(question.notes.map(midiOf))
          : noKeys,
    [question, played],
  );
  return (
    <section
      ref={stage}
      className="panel drill"
      aria-label={exercise.title}
      data-phase={phase}
      data-seed={seed}
    >
      <div className="drill-head">
        <div>
          <h2>{exercise.title}</h2>
          <p className="hint">{exercise.how}</p>
        </div>
        {running && (
          <span className="drill-count">
            {index + 1} de {questions.length}
          </span>
        )}
      </div>

      {plays && !running && (
        <fieldset className="drill-setup">
          <legend className="sr-only">Como conferir</legend>
          <Choice
            label="Conferir com"
            value={prefs.input}
            options={[
              ['midi', 'Piano MIDI'],
              ['screen', 'Teclado na tela'],
              ['self', 'Eu mesmo avalio'],
            ]}
            onChange={change}
            hint={
              prefs.input === 'midi'
                ? 'O app ouve o acorde pelo cabo USB ou Bluetooth.'
                : prefs.input === 'screen'
                  ? 'Toque as notas do acorde no teclado desenhado, uma de cada vez.'
                  : 'Para piano acústico: toque, veja a resposta e diga se acertou.'
            }
          />
          {byMidi && <MidiPanel midi={midi} />}
        </fieldset>
      )}

      {running && (
        <div className="drill-question" key={index}>
          <p className="drill-prompt">{question.prompt}</p>
          <p className="drill-about">{question.about}</p>
          {melody && (
            <div className="drill-melody">
              <ScoreSheet
                exercise={melody}
                label={`Melodia: ${list.format(melody.events.flatMap(e => e.pitches.map(pitchName)))}`}
                statuses={noStatuses}
                extras={null}
                cursor={null}
                covered={null}
                named={turn.over ? 'all' : null}
              />
            </div>
          )}
          {question.kind === 'choose' && question.circle ? (
            <Circle
              label="Respostas"
              names={question.circle === 'names' || turn.over}
              classOf={(_, i) =>
                turn.tried.includes(i) ? 'is-wrong' : turn.over && i === question.answer ? 'is-right' : ''
              }
              isOff={i => turn.over || turn.tried.includes(i)}
              onPick={choose}
            />
          ) : question.kind === 'choose' ? (
            <div className="drill-options" role="group" aria-label="Respostas">
              {question.options.map((option, i) => {
                const wrong = turn.tried.includes(i),
                  answered = turn.over && i === question.answer;
                return (
                  <button
                    key={option}
                    type="button"
                    className={`btn secondary ${wrong ? 'is-wrong' : ''} ${answered ? 'is-right' : ''}`}
                    aria-disabled={turn.over || wrong}
                    onClick={() => choose(i)}
                  >
                    {wrong && <X size={15} aria-label="Errada:" />}
                    {answered && <Check size={15} aria-label="Certa:" />}
                    {option}
                  </button>
                );
              })}
            </div>
          ) : (
            input !== 'self' && (
              <p className="drill-held">
                {heldNames.length
                  ? heldNames.join(' – ')
                  : question.kind === 'notes'
                    ? 'Toque as notas na ordem, em qualquer oitava.'
                    : 'Toque as notas, em qualquer ordem e oitava.'}
                {!turn.over && heldNames.length > 0 && ' – …'}
              </p>
            )
          )}
          <p
            className={`drill-message ${turn.over ? (turn.helped ? 'is-helped' : 'is-right') : ''}`}
            role="status"
          >
            {turn.over || turn.revealed ? (
              <>
                {turn.over && (turn.helped ? 'Veja: ' : 'Certo! ')}
                {question.explain}
              </>
            ) : (
              turn.message
            )}
          </p>
        </div>
      )}

      {phase === 'done' && (
        <div className="reading-outcome">
          <p className="reading-score-number">
            <strong>{Math.round((100 * right) / questions.length)}%</strong>
            <span>
              {right} de {questions.length} de primeira
            </span>
          </p>
          <div className="grow">
            <p>
              {right === questions.length
                ? 'Tudo certo de primeira. Tente em outro tom.'
                : right >= questions.length * 0.7
                  ? 'Bom caminho. Mais uma rodada fixa o que faltou.'
                  : 'Volte à explicação do nível, ouça o quadro com calma e tente de novo.'}
            </p>
            {review.length > 0 && <p>Para rever: {review.join('; ')}.</p>}
            {plays && input !== 'self' && (
              <p className="hint">
                Em média,{' '}
                {pace.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s por{' '}
                {question.kind === 'notes'
                  ? 'pergunta.'
                  : 'acorde. Abaixo de 3 s, já dá para acompanhar uma música lenta.'}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="reading-actions">
        {running && turn.over && (turn.helped || index + 1 < questions.length) && (
          <button type="button" className="btn" autoFocus={!plays} onClick={() => advance(results)}>
            <ArrowRight size={17} />
            {index + 1 < questions.length ? 'Próxima' : 'Ver resultado'}
          </button>
        )}
        {running && plays && input === 'self' && !turn.over && (
          <>
            {!turn.revealed ? (
              <button type="button" className="btn" onClick={() => setTurn({ ...turn, revealed: true })}>
                <Eye size={17} />
                Ver resposta
              </button>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => close(turn)}>
                  <Check size={17} />
                  Acertei
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => close({ ...turn, helped: true })}
                >
                  <X size={17} />
                  Errei
                </button>
              </>
            )}
          </>
        )}
        {running && plays && input !== 'self' && !turn.over && (
          <button type="button" className="btn secondary" onClick={hint}>
            <Lightbulb size={16} />
            Dica
          </button>
        )}
        {running && question.sound && (
          <button
            type="button"
            className="btn secondary"
            onClick={() => play(question.sound!, paceOf(question))}
          >
            <Volume2 size={17} />
            Ouvir de novo
          </button>
        )}
        {running ? (
          <button type="button" className="btn secondary" onClick={stop}>
            <Square size={15} />
            Parar
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => void start()}>
            {phase === 'done' ? <RotateCcw size={16} /> : <Play size={17} />}
            {phase === 'done' ? 'Outra rodada' : 'Começar'}
          </button>
        )}
        {phase === 'done' && onNext && (
          <button type="button" className="btn secondary" onClick={onNext}>
            <SkipForward size={16} />
            Próximo exercício
          </button>
        )}
        {message && (
          <p className="reading-message" role="status">
            {message}
          </p>
        )}
      </div>

      {running && plays && (input === 'screen' || turn.revealed || (turn.over && turn.helped)) && (
        <PianoKeys
          low={KEYBOARD[0]}
          high={KEYBOARD[1]}
          hint={turn.over || turn.revealed ? answerKeys : turn.hint}
          onPress={key => {
            play([[key]], 0.6);
            if (input === 'screen') press(key);
          }}
        />
      )}
    </section>
  );
}
