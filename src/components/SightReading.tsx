import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Lightbulb,
  Play,
  RotateCcw,
  Shuffle,
  SkipForward,
  Square,
  Usb,
  Volume2,
} from 'lucide-react';
import { setActivity } from '../activity';
import { db } from '../db';
import { defaultConfig, localDay, type Hand, type Rating } from '../domain';
import { PracticeEngine } from '../practice/engine';
import { keptFrom, nextOf, rangeTitle, startingBpm, WHOLE, type PiecePlan } from '../practice/piece-study';
import { dayOf, plural, ratingLabels, relativeDay } from '../practice/stats';
import { exerciseOf, type Book } from '../sightreading/book';
import { passagesOf, reportOf, type BarReport, type Passage } from '../sightreading/diagnosis';
import { FollowJudge } from '../sightreading/follow';
import {
  generateExercise,
  newSeed,
  targetsOf,
  type Exercise,
  type PrintedExercise,
  type ReadingOptions,
} from '../sightreading/generator';
import {
  insightOf,
  resultOf,
  TempoJudge,
  WaitJudge,
  type ExtraNote,
  type NoteStatus,
  type ReadingResult,
} from '../sightreading/judge';
import { allKeys, levels, levelSpec, meters, type Meter } from '../sightreading/levels';
import { connectMidi, onMidiNote, reconnectMidi, useMidi, type MidiStatus } from '../sightreading/midi';
import {
  bookProgress,
  levelAdvice,
  measuredOf,
  readingScore,
  recentMean,
  type MeasuredReading,
  type Reading,
} from '../sightreading/model';
import { isMinorKey, keyName, midiLabel, midiName, midiOf, pitchName } from '../sightreading/music';
import { barNumbers, onlyHand, pulseAt, pulseOf } from '../sightreading/page';
import { playExercise, playTone } from '../sightreading/player';
import {
  barChoices,
  bookTempos,
  bpmRange,
  defaultPrefs,
  levelBpm,
  loadPrefs,
  PLAIN_BPM,
  plainRange,
  savePrefs,
  type PrefsKey,
  type ReadingPrefs,
} from '../sightreading/prefs';
import { recordReading, type SessionOf } from '../sightreading/store';
import { timingOf, type Timing } from '../sightreading/timing';
import {
  hasDistance,
  hasFingers,
  SCALE_BPM,
  type ScaleChoices,
  type ScalePattern,
} from '../warmups/scale-book';
import { errorText, Field, Modal, type Notify } from './common';
import NumberField from './practice/NumberField';
import Diagnosis, { BarPicker } from './practice/Diagnosis';
import PassagePicker from './practice/PassagePicker';
import BookPicker, { figureOf, figures, pieceNumber, tempoText } from './reading/BookPicker';
import { Pace, PaceHistory } from './reading/Pace';
import PianoKeys from './reading/PianoKeys';
import ScaleStudies from './reading/ScaleStudies';
import ScoreSheet, { MarkIcon } from './reading/ScoreSheet';
import StudyPicker, { countedFigure } from './reading/StudyPicker';
import '../styles/sight-reading.css';

type Phase = 'ready' | 'starting' | 'running' | 'done';
/** Looking at the page before playing counts as study, up to this long. */
const LOOK_SECONDS = 60;
/** A pause longer than this between two notes is not reading time. */
const IDLE_SECONDS = 30;
/** Silence, in ms, that ends a piece whose last notes were reached but not all played. */
const QUIET_MS = 2500;
/** Right after the end, a click meant for "Parar" must not skip the result. */
const END_GUARD_MS = 700;

interface Run {
  judge: WaitJudge | TempoJudge | FollowJudge | null;
  engine: PracticeEngine | null;
  /** Seconds of the timeline where the first bar starts. */
  origin: number;
  startedAt: string;
  /** Study time before the last key, and when that was (performance.now). */
  seconds: number;
  last: number;
}
interface Marks {
  statuses: ReadonlyMap<string, NoteStatus>;
  extras: readonly ExtraNote[];
}
interface Finished {
  result: ReadingResult;
  insight: string;
  attempt: number;
  /** null when there was too little to measure; missing when the app cannot tell when a key went down. */
  timing?: Timing | null;
  before?: MeasuredReading;
  /** Bar by bar, after a whole piece in Praticar: this time, and the plan that was followed until then. */
  piece?: { report: BarReport[]; passages: Passage[]; plan: PiecePlan };
}
const noMarks: Marks = { statuses: new Map(), extras: [] };
const noKeys: ReadonlySet<number> = new Set();
const list = new Intl.ListFormat('pt-BR');

const handOf = (exercise: Exercise): Hand => (exercise.hands.length === 2 ? 'both' : exercise.hands[0]);
const handText: Record<Hand, string> = {
  right: 'mão direita',
  left: 'mão esquerda',
  both: 'duas mãos',
};
/** "nº 7, Allegro"; the number of a scale is only an address. */
const nameOf = ({ number, title }: PrintedExercise['printed'], scale: boolean) =>
  scale ? title : `${pieceNumber(number)}, ${title}`;
const describe = (exercise: Exercise, scale: boolean) =>
  `${exercise.printed ? nameOf(exercise.printed, scale) : keyName(exercise.key)}, ${exercise.meter}, ${exercise.bars} compassos, ${handText[handOf(exercise)]}`;

function startPrefs(key: PrefsKey) {
  // Where the browser has no MIDI (iPad), the acoustic piano is the usual companion.
  const midi = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  return loadPrefs(key, {
    ...defaultPrefs,
    input: midi ? 'midi' : 'self',
    mode: key === 'compasso.piece' ? 'free' : 'wait',
  });
}
const optionsOf = ({ level, hands, key, meter, bars }: ReadingPrefs): ReadingOptions => ({
  level,
  hands,
  key,
  meter,
  bars,
});

const patternText: Record<ScalePattern, string> = {
  octaves: 'Em oitavas',
  thirds: 'Em terças',
  sixths: 'Em sextas',
  'double-thirds': 'Terças duplas',
  contrary: 'Movimento contrário',
};
/** What each hand does, where the name does not say it all. */
const patternHint: Partial<Record<ScalePattern, string>> = {
  thirds: 'A esquerda começa na tônica, e a direita, uma terça mais uma oitava acima.',
  sixths: 'A direita começa na tônica, e a esquerda, uma sexta abaixo.',
  'double-thirds':
    'Cada mão toca duas notas por vez. Sem dedilhado: há mais de um usual; siga o do seu professor ou método.',
  contrary: 'As duas mãos saem da mesma tecla, abrem e voltam.',
};

/** What to do after a whole piece that left something to practise. */
const startWith = (passage: Passage) =>
  `Comece ${passage.from === passage.to ? 'pelo' : 'pelos'} ${rangeTitle(passage).toLowerCase()}: ${passage.why}.`;

/** A technique book, open in Aquecimento, or a piece of the repertoire, in Praticar. */
export interface Study {
  book: Book;
  /** Number of the study in the address; the first one when it is missing. */
  number?: string;
  onOpen: (number: string) => void;
  onRemove?: () => void;
  /** The book is the one of the scales, written by the app from these choices. */
  scales?: { choices: ScaleChoices; onChange: (patch: Partial<ScaleChoices>) => void };
  /** The book is a piece, whole and then in passages (see practice/piece-study.ts). */
  piece?: { plan: PiecePlan; session: SessionOf; onNotes: () => void };
}

/**
 * The whole screen of Leitura or, with `study`, the same desk for a technique book of Aquecimento or a piece of
 * the repertoire in Praticar.
 */
export default function SightReading({ study, notify }: { study?: Study; notify: Notify }) {
  const prefsKey = study?.piece ? 'compasso.piece' : study ? 'compasso.studies' : 'compasso.reading';
  const [prefs, setPrefs] = useState(() => startPrefs(prefsKey));
  const [page, setPage] = useState(() => {
    const seed = newSeed();
    return { seed, exercise: generateExercise(optionsOf(prefs), seed) };
  });
  const { seed } = page;
  const scales = study?.scales,
    work = study?.piece;
  const [phase, setPhase] = useState<Phase>('ready'),
    [attempt, setAttempt] = useState(1),
    [marks, setMarks] = useState(noMarks),
    [cursor, setCursor] = useState<number | null>(null),
    [count, setCount] = useState<number | null>(null),
    [message, setMessage] = useState(''),
    [hinted, setHinted] = useState<ReadonlySet<string>>(new Set()),
    [outcome, setOutcome] = useState<Finished | null>(null),
    [names, setNames] = useState(false),
    [listening, setListening] = useState(false),
    [help, setHelp] = useState(false);
  const midi = useMidi();
  const stage = useRef<HTMLElement>(null);
  const run = useRef<Run | null>(null),
    audio = useRef<AudioContext | null>(null),
    stopListening = useRef<(() => void) | null>(null),
    shownAt = useRef(0),
    endedAt = useRef(0),
    quiet = useRef(0),
    /** A finished exercise still waiting for the student's own evaluation. */
    unrated = useRef<{ seconds: number; startedAt: string; hand: Hand } | null>(null);
  const readings = useLiveQuery(() =>
    db.readings
      .orderBy('createdAt')
      .reverse()
      .filter(r => !r.use)
      .limit(400)
      .toArray(),
  );

  const fromBook = !!study || prefs.source === 'book';
  const books = useLiveQuery(() =>
    db.readingBooks
      .orderBy('createdAt')
      .filter(b => b.use !== 'warmup')
      .toArray(),
  );
  const book = study?.book ?? ((fromBook && (books?.find(b => b.id === prefs.book) ?? books?.[0])) || null);
  const wanted = study ? study.number : prefs.piece;
  const piece = book && (book.pieces.find(p => p.number === wanted) ?? book.pieces[0]);
  const { printed, problem } = useMemo((): { printed: PrintedExercise | null; problem: string } => {
    if (!piece) return { printed: null, problem: '' };
    try {
      const whole = exerciseOf(piece);
      const one = prefs.hands === 'right' || prefs.hands === 'left' ? prefs.hands : null;
      return { printed: one ? onlyHand(whole, one) : whole, problem: '' };
    } catch (error) {
      return { printed: null, problem: errorText(error) };
    }
  }, [piece, prefs.hands]);
  const exercise: Exercise = printed ?? page.exercise;
  /** The piece of Praticar is on the desk from its first bar to the last. */
  const isWhole = !!work && piece?.number === WHOLE;
  const bookId = book?.id;
  const bookReadings = useLiveQuery(
    () => (bookId ? db.readings.filter(r => r.book === bookId).toArray() : []),
    [bookId],
  );
  const progress = useMemo(() => bookProgress(bookReadings ?? [], bookId ?? ''), [bookReadings, bookId]);
  const measured = useMemo(
    () => (piece && bookReadings ? measuredOf(bookReadings, piece.number) : []),
    [bookReadings, piece],
  );
  /** A generated page is always new; a piece of a book may have been read on another day. */
  const turn = attempt + (piece ? (progress.get(piece.number)?.times ?? 0) : 0);

  /** Many books give no metronome number: then the student does, and each piece goes on from its last one. */
  const [plainBpm, setPlainBpm] = useState<{ piece: string; bpm: number } | null>(null);
  const plainKey = `${bookId}/${piece?.number}`;
  const bookBpm = printed?.printed.tempo?.bpm;
  const bpm = !printed
    ? (prefs.bpm ?? levelBpm(prefs.level, page.exercise.meter))
    : bookBpm
      ? Math.max(20, Math.round((bookBpm * prefs.bookTempo) / 100))
      : plainBpm?.piece === plainKey
        ? plainBpm.bpm
        : ((piece &&
            (progress.get(piece.number)?.lastBpm ?? (work && startingBpm(work.plan, piece.number)))) ??
          (scales ? SCALE_BPM : PLAIN_BPM));
  /** What the metronome counts: a slow half note goes by quarters. */
  const counted = printed && pulseAt(printed, bpm);
  const countedBeat = counted?.beat;
  const { beat, perBar, beats, ticks, regular } = useMemo(
    () => pulseOf(exercise, countedBeat),
    [exercise, countedBeat],
  );
  const pulseBpm = counted?.bpm ?? bpm;
  /** The figure of the tempo, in sixteenths: the one of the book, whatever the metronome counts. */
  const figure = printed?.printed.beat ?? beat;
  const beatSeconds = 60 / pulseBpm;
  const busy = phase === 'starting' || phase === 'running';

  const openAudio = () => {
    if (!audio.current || audio.current.state === 'closed') audio.current = new AudioContext();
    void audio.current.resume().catch(() => {});
    return audio.current;
  };
  const fail = useCallback(
    (error: unknown) => notify(`Não foi possível guardar a leitura. ${errorText(error)}`, 'error'),
    [notify],
  );
  /** The session of the history that holds the time. */
  const sitting = !study
    ? undefined
    : !work
      ? `Aquecimento · ${study.book.title}`
      : isWhole
        ? `Peça inteira · ${study.book.title}`
        : `${piece?.title} · ${study.book.title}`;
  const pieceId = work?.session.pieceId,
    segmentId = work?.session.segmentId;
  const record = useCallback(
    (seconds: number, startedAt: string, hand: Hand, result?: Parameters<typeof recordReading>[3]) =>
      recordReading(seconds, startedAt, hand, result, sitting, pieceId ? { pieceId, segmentId } : {}),
    [sitting, pieceId, segmentId],
  );
  /** Keeps the time of an exercise left without an evaluation. */
  const settle = useCallback(() => {
    const pending = unrated.current;
    unrated.current = null;
    if (pending) record(pending.seconds, pending.startedAt, pending.hand).catch(fail);
  }, [fail, record]);

  const clear = () => {
    stopListening.current?.();
    clearTimeout(quiet.current);
    setMarks(noMarks);
    setCursor(null);
    setCount(null);
    setMessage('');
    setHinted(new Set());
    setOutcome(null);
    setNames(false);
    setPhase('ready');
    shownAt.current = performance.now();
  };
  const open = (next: ReadingPrefs) => {
    settle();
    if (next.source === 'generated') {
      const seed = newSeed();
      setPage({ seed, exercise: generateExercise(optionsOf(next), seed) });
    }
    setAttempt(1);
    clear();
  };
  const change = (patch: Partial<ReadingPrefs>, fresh = false) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(prefsKey, next);
    // Another way of checking applies to the same page; other notes need a new one.
    if (fresh) open(next);
    else if (phase === 'done') repeat();
  };
  const openPiece = (book: string, piece: string) =>
    study ? study.onOpen(piece) : change({ source: 'book', book, piece }, true);
  const repeat = () => {
    // A finished piece of a book is counted by its result, unless the student did not evaluate it.
    if (!printed || unrated.current) setAttempt(n => n + 1);
    settle();
    clear();
  };

  const show = (current: Run) => {
    const { judge } = current;
    if (judge) setMarks({ statuses: new Map(judge.statuses), extras: [...judge.extras] });
  };
  const finish = (current: Run) => {
    if (run.current !== current) return;
    run.current = null;
    clearTimeout(quiet.current);
    endedAt.current = performance.now();
    const { judge, engine, startedAt } = current;
    const seconds = current.seconds + (engine ? engine.elapsed : 0);
    void engine?.destroy();
    const hand = handOf(exercise);
    if (judge instanceof FollowJudge && !judge.finish()) {
      clear();
      setMessage('Não reconheci esta peça no que foi tocado. Confira o começo e tente de novo.');
      record(seconds, startedAt, hand).catch(fail);
      return;
    }
    setPhase('done');
    setCursor(null);
    setCount(null);
    setHinted(new Set());
    if (!judge) {
      unrated.current = { seconds, startedAt, hand };
      setMessage('');
      return;
    }
    if (judge instanceof TempoJudge) judge.finish();
    show(current);
    const result = resultOf(judge);
    // Clicks of a mouse say nothing about the pulse of the hands.
    const timing = prefs.input === 'midi' ? timingOf(exercise, judge, figure) : undefined;
    let bars: Finished['piece'];
    if (work && isWhole) {
      const report = reportOf(exercise, judge);
      const kept = keptFrom(
        work.plan,
        report.map(bar => bar.score),
      );
      bars = { report, passages: [...passagesOf(report), ...kept], plan: work.plan };
    }
    setOutcome({
      result,
      insight: bars?.passages.length
        ? startWith(bars.passages[0])
        : insightOf(exercise, judge, !!study, timing?.even),
      attempt: turn,
      timing,
      before: measured.find(r => r.hands === hand && r.mode === prefs.mode),
      piece: bars,
    });
    setMessage(`Fim: ${result.score}%.`);
    const pace = timing && {
      playedBpm: timing.bpm,
      variation: timing.variation,
      pauses: timing.pauses,
    };
    record(seconds, startedAt, hand, {
      ...summary(),
      ...result,
      ...pace,
      ...(bars && { perBar: bars.report.map(bar => bar.score), passages: bars.passages }),
    }).catch(fail);
  };
  const summary = () => ({
    ...(exercise.printed
      ? { book: bookId, piece: exercise.printed.number, title: exercise.printed.title }
      : { level: prefs.level, key: exercise.key }),
    ...(study && { use: work ? ('piece' as const) : ('warmup' as const) }),
    meter: exercise.meter,
    bars: exercise.bars,
    hands: handOf(exercise),
    mode: prefs.mode,
    input: prefs.input,
    bpm: prefs.mode === 'tempo' ? bpm : undefined,
    attempt: turn,
  });
  const evaluate = (result: { rating: Rating } | { passages: Passage[] }) => {
    const pending = unrated.current;
    unrated.current = null;
    if (!pending) return;
    record(pending.seconds, pending.startedAt, pending.hand, { ...summary(), ...result }).then(
      () => setMessage('passages' in result ? 'Trechos separados.' : 'Avaliação guardada.'),
      fail,
    );
  };
  /** Ends early: the time counts, the result does not. */
  const stop = async () => {
    const current = run.current;
    if (!current) return;
    run.current = null;
    const seconds = current.seconds + (current.engine ? current.engine.elapsed : idle(current));
    void current.engine?.destroy();
    // Notes already played were read: the next try is no longer at first sight.
    const { judge } = current;
    if (!judge || judge.statuses.size || (judge instanceof FollowJudge && judge.heard))
      setAttempt(n => n + 1);
    clear();
    await record(seconds, current.startedAt, handOf(exercise)).catch(fail);
  };
  const idle = (current: Run) => Math.min(IDLE_SECONDS, (performance.now() - current.last) / 1000);

  const start = async () => {
    settle();
    stopListening.current?.();
    if (prefs.input === 'midi') {
      const { state, inputs } = midi.state === 'ready' ? midi : await connectMidi();
      if (state !== 'ready' || !inputs.length) {
        setMessage('Nenhum piano conectado. Ligue o cabo USB ou escolha outra forma de conferir.');
        return;
      }
    }
    const looked = Math.min(LOOK_SECONDS, (performance.now() - shownAt.current) / 1000);
    const current: Run = {
      judge: null,
      engine: null,
      origin: 0,
      startedAt: new Date(Date.now() - looked * 1000).toISOString(),
      seconds: looked,
      last: performance.now(),
    };
    setMarks(noMarks);
    setMessage('');
    if (prefs.mode !== 'tempo') {
      if (prefs.input !== 'self') {
        current.judge = prefs.mode === 'free' ? new FollowJudge(exercise) : new WaitJudge(exercise);
        setCursor(current.judge.tick);
      }
      if (prefs.input === 'screen') openAudio();
      run.current = current;
      setPhase('running');
      return;
    }
    if (prefs.input !== 'self') {
      const tick = beatSeconds / beat;
      // A pulse of half notes holds eight sixteenths: notes are placed by its quarters.
      current.judge = new TempoJudge(exercise, tick, beat < 8 ? beatSeconds : 4 * tick);
    }
    const context = openAudio();
    const engine = new PracticeEngine(
      {
        ...defaultConfig,
        bpm: pulseBpm,
        // The engine only needs the number of beats. Where the meter changes, all of them sound alike.
        numerator: regular ? perBar : 1,
        bars: regular ? beats / perBar : beats,
        repetitions: 1,
        restSeconds: 0,
        countInBars: (perBar < 3 ? 2 : 1) * (regular ? 1 : perBar),
      },
      (elapsed, complete) => {
        if (run.current !== current) return;
        const time = elapsed - current.origin - (context.outputLatency || context.baseLatency || 0);
        if (!prefs.metronome && time > -beatSeconds / 2) engine.setVolume(0);
        if (time < 0) setCount((Math.floor(elapsed / beatSeconds) % perBar) + 1);
        else {
          setCount(null);
          setCursor(Math.floor(time / beatSeconds) * beat);
          if (current.judge instanceof TempoJudge && current.judge.expire(time)) show(current);
        }
        if (complete) finish(current);
      },
      {
        context,
        onInterrupted: () => {
          if (run.current !== current) return;
          void stop();
          notify('O áudio foi interrompido. Comece de novo.', 'info');
        },
      },
    );
    current.engine = engine;
    current.origin = engine.rounds[0].practiceStart;
    run.current = current;
    setPhase('starting');
    try {
      await engine.start();
      if (run.current === current) setPhase('running');
    } catch (error) {
      if (run.current !== current) return;
      run.current = null;
      void engine.destroy();
      clear();
      notify(errorText(error), 'error');
    }
  };

  const press = (key: number, time: number) => {
    const current = run.current;
    if (!current?.judge) return;
    if (current.judge instanceof WaitJudge) {
      current.seconds += idle(current);
      current.last = performance.now();
      const answer = current.judge.press(key, time / 1000);
      if (answer === 'ignored') return;
      show(current);
      const elsewhere = current.judge.pending.some(t => t.midi % 12 === key % 12);
      setMessage(
        answer !== 'wrong'
          ? ''
          : elsewhere
            ? `${midiName(key)} é a nota certa, mas em outra oitava.`
            : `Você tocou ${midiName(key)}. Olhe a nota de novo.`,
      );
      setCursor(current.judge.tick);
      if (answer === 'right') setHinted(new Set());
      if (current.judge.done) finish(current);
      return;
    }
    if (current.judge instanceof FollowJudge) {
      const follow = current.judge;
      current.seconds += idle(current);
      current.last = performance.now();
      follow.press(key, time / 1000);
      setCursor(follow.tick);
      clearTimeout(quiet.current);
      if (follow.done) finish(current);
      else if (follow.atEnd)
        quiet.current = window.setTimeout(() => latest.current.finish(current), QUIET_MS);
      return;
    }
    const { engine, origin } = current;
    if (!engine?.running) return;
    const latency = audio.current?.outputLatency || audio.current?.baseLatency || 0;
    const delay = Math.max(0, (performance.now() - time) / 1000);
    const at = engine.elapsed - origin - latency - delay;
    if (current.judge.press(key, at, time / 1000) !== 'ignored') show(current);
  };
  const hint = () => {
    const judge = run.current?.judge;
    if (!(judge instanceof WaitJudge)) return;
    judge.help();
    const pending = judge.pending;
    setHinted(new Set(pending.map(t => t.id)));
    setMessage(
      `Dica: ${list.format(pending.map(t => pitchName(exercise.events[t.event].pitches[t.pitch])))}. Conta como nota corrigida.`,
    );
  };
  const listen = () => {
    if (stopListening.current) return stopListening.current();
    setListening(true);
    stopListening.current = playExercise(openAudio(), exercise, beatSeconds / beat, ticks, tick => {
      setCursor(tick === null ? null : Math.floor(tick / 2) * 2);
      if (tick !== null) return;
      stopListening.current = null;
      setListening(false);
    });
  };

  // The MIDI listener, the leave guard and the clean-up always see the current render.
  const latest = useRef({ press, stop, settle, clear, finish });
  useEffect(() => {
    latest.current = { press, stop, settle, clear, finish };
  });
  /** Another study in the address: whatever was going on with the one before is over. */
  const studied = scales ? piece : study && piece?.number,
    shownStudy = useRef(studied);
  useLayoutEffect(() => {
    if (shownStudy.current === studied) return;
    shownStudy.current = studied;
    void latest.current.stop();
    latest.current.settle();
    setAttempt(1);
    latest.current.clear();
  }, [studied]);
  const byMidi = prefs.input === 'midi';
  useEffect(() => {
    if (!byMidi) return;
    void reconnectMidi();
    return onMidiNote((key, time) => latest.current.press(key, time));
  }, [byMidi]);
  useEffect(() => {
    shownAt.current = performance.now();
    return () => {
      stopListening.current?.();
      clearTimeout(quiet.current);
      void latest.current.stop();
      latest.current.settle();
      setActivity('reading', null);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    // The score comes into view before the first note, count-in included.
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  }, [busy]);
  const tempo = prefs.mode === 'tempo';
  const what = !exercise.printed
    ? `Nível ${exercise.level}`
    : scales || work
      ? exercise.printed.title
      : pieceNumber(exercise.printed.number);
  const screen = work ? 'Praticar' : study ? 'Aquecimento' : 'Leitura';
  useEffect(() => {
    setActivity(
      'reading',
      busy
        ? {
            kind: 'practice',
            // Without its own pulse, the floating metronome stays available.
            timerOnly: !tempo,
            label: `${screen} · ${what}`,
            stop: () => latest.current.stop(),
          }
        : null,
    );
  }, [busy, tempo, what, screen]);
  useEffect(() => {
    if (!busy) return;
    // Reading at the piano has no touch on the screen for minutes.
    let lock: WakeLockSentinel | undefined,
      over = false;
    navigator.wakeLock?.request('screen').then(
      sentinel => {
        if (over) void sentinel.release();
        else lock = sentinel;
      },
      () => {},
    );
    const hide = () => {
      // A hidden page cannot keep the pulse.
      if (!document.hidden || !tempo) return;
      void latest.current.stop();
      notify('O exercício parou porque o app saiu da tela.', 'info');
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      over = true;
      void lock?.release().catch(() => {});
      document.removeEventListener('visibilitychange', hide);
    };
  }, [busy, tempo, notify]);

  const at = book && piece ? book.pieces.indexOf(piece) : -1,
    lastPiece = !!book && at === book.pieces.length - 1;
  /** In a piece, the passage that is still to be done, and at the end the whole again; null when there is none. */
  const nextPart = work && piece ? nextOf(work.plan, piece.number) : null;
  const nextPassage = work?.plan.passages.find(p => p.number === nextPart);
  /** A passage is repeated until it is ready; the whole piece, only when it left nothing to practise. */
  const repeats =
    !!study &&
    !(nextPart && (isWhole || work!.plan.passages.some(p => p.number === piece?.number && p.ready)));
  const following = () => {
    if (work) return nextPart ? study.onOpen(nextPart) : undefined;
    if (book && printed) openPiece(book.id, book.pieces[lastPiece ? 0 : at + 1].number);
    else open(prefs);
  };
  const followingText = work
    ? nextPassage
      ? `Praticar ${rangeTitle(nextPassage).toLowerCase()}`
      : 'Tocar a peça inteira'
    : scales
      ? 'Próxima escala'
      : study
        ? 'Próximo estudo'
        : !printed
          ? 'Próximo exercício'
          : lastPiece
            ? 'Voltar à primeira'
            : 'Próxima peça';
  const canFollow = work ? !!nextPart : !lastPiece;
  /** Where nothing marks the end, the student does; what was played until there is judged. */
  const conclude = () => {
    const current = run.current;
    if (!current) return;
    // The app hears nothing in a self-evaluation: it counts up to ten seconds per bar.
    current.seconds += current.judge
      ? idle(current)
      : Math.min(exercise.bars * 10, (performance.now() - current.last) / 1000);
    finish(current);
  };
  const concludes = phase === 'running' && !tempo && (prefs.mode === 'free' || prefs.input === 'self');
  const main = () => {
    if (busy) return void stop();
    if (phase === 'ready') return void start();
    if (performance.now() - endedAt.current <= END_GUARD_MS) return;
    if (!repeats) return following();
    // Technique is made of repetitions: the same study starts again at once.
    repeat();
    void start();
  };
  const range = useMemo(() => {
    const keys = exercise.events.flatMap(e => e.pitches.map(midiOf));
    return [Math.min(...keys), Math.max(...keys)] as const;
  }, [exercise]);
  const hintKeys = useMemo(
    () =>
      hinted.size
        ? new Set(
            targetsOf(exercise)
              .filter(t => hinted.has(t.id))
              .map(t => t.midi),
          )
        : noKeys,
    [exercise, hinted],
  );
  const spec = levelSpec(prefs.level);
  const oneHand = prefs.hands === 'right' || prefs.hands === 'left';
  const custom = fromBook
    ? oneHand
    : prefs.hands !== 'auto' || prefs.key !== 'auto' || prefs.meter !== 'auto' || !!prefs.bars;
  const selfDone = phase === 'done' && prefs.input === 'self';

  const fields = (
    <>
      <div className="reading-fields">
        <Field label="Mãos">
          <select
            value={fromBook && !oneHand ? 'auto' : prefs.hands}
            onChange={e => change({ hands: e.target.value as ReadingPrefs['hands'] }, true)}
          >
            <option value="auto">{fromBook ? 'As duas' : 'Do nível'}</option>
            <option value="right">Direita</option>
            <option value="left">Esquerda</option>
            {!fromBook && <option value="both">As duas</option>}
          </select>
        </Field>
        {scales && (
          <>
            <Field label="Variação">
              <select
                value={scales.choices.pattern}
                onChange={e => scales.onChange({ pattern: e.target.value as ScalePattern })}
              >
                {(Object.keys(patternText) as ScalePattern[]).map(pattern => (
                  <option key={pattern} value={pattern}>
                    {patternText[pattern]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Extensão">
              <select
                value={scales.choices.octaves}
                onChange={e => scales.onChange({ octaves: Number(e.target.value) as 1 | 2 })}
              >
                <option value={1}>Uma oitava</option>
                <option value={2}>Duas oitavas</option>
              </select>
            </Field>
            {!oneHand && hasDistance(scales.choices.pattern) && (
              <Field label="Distância entre as mãos">
                <select
                  value={scales.choices.apart}
                  onChange={e => scales.onChange({ apart: Number(e.target.value) as 1 | 2 })}
                >
                  <option value={1}>Uma oitava</option>
                  <option value={2}>Duas oitavas</option>
                </select>
              </Field>
            )}
          </>
        )}
        {fromBook && tempo && piece && !bookBpm && (
          <NumberField
            label={`Andamento (${countedFigure(piece)} por minuto)`}
            value={bpm}
            min={plainRange[0]}
            max={plainRange[1]}
            onChange={value => setPlainBpm({ piece: plainKey, bpm: value })}
          />
        )}
        {fromBook && tempo && !!bookBpm && (
          <Field label="Andamento">
            <select value={prefs.bookTempo} onChange={e => change({ bookTempo: Number(e.target.value) })}>
              {bookTempos.map(part => (
                <option key={part} value={part}>
                  {part === 100 ? 'O do livro' : `${part}% do livro`}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!fromBook && (
          <>
            <Field label="Tonalidade">
              <select value={prefs.key} onChange={e => change({ key: e.target.value }, true)}>
                <option value="auto">Do nível</option>
                {[false, true].map(minor => (
                  <optgroup key={String(minor)} label={minor ? 'Menores' : 'Maiores'}>
                    {allKeys
                      .filter(key => isMinorKey(key) === minor)
                      .map(key => (
                        <option key={key} value={key}>
                          {keyName(key)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label="Compasso">
              <select
                value={prefs.meter}
                onChange={e => change({ meter: e.target.value as 'auto' | Meter }, true)}
              >
                <option value="auto">Do nível</option>
                {Object.keys(meters).map(meter => (
                  <option key={meter}>{meter}</option>
                ))}
              </select>
            </Field>
            <Field label="Tamanho">
              <select value={prefs.bars} onChange={e => change({ bars: Number(e.target.value) }, true)}>
                <option value={0}>Do nível ({spec.bars} compassos)</option>
                {barChoices.map(bars => (
                  <option key={bars} value={bars}>
                    {bars} compassos
                  </option>
                ))}
              </select>
            </Field>
            {tempo && (
              <NumberField
                label={`Andamento (${beat === 6 ? 'semínimas pontuadas' : 'semínimas'}/min)`}
                value={bpm}
                min={bpmRange[0]}
                max={bpmRange[1]}
                onChange={value => change({ bpm: value })}
              />
            )}
          </>
        )}
      </div>
      {scales && patternHint[scales.choices.pattern] && (!oneHand || !hasFingers(scales.choices.pattern)) && (
        <p className="hint">{patternHint[scales.choices.pattern]}</p>
      )}
      {(tempo || scales) && (
        <div className="reading-toggles">
          {scales && hasFingers(scales.choices.pattern) && (
            <label>
              <input
                type="checkbox"
                checked={scales.choices.allFingers}
                onChange={e => scales.onChange({ allFingers: e.target.checked })}
              />
              Dedo em todas as notas (desligado, só nas pontas e nas passagens do polegar)
            </label>
          )}
          {tempo && (
            <label>
              <input
                type="checkbox"
                checked={prefs.metronome}
                onChange={e => change({ metronome: e.target.checked })}
              />
              Metrônomo durante {scales ? 'a escala' : study ? 'o estudo' : 'a leitura'} (desligado, ele só
              conta a entrada)
            </label>
          )}
          {!study && (
            <label>
              <input
                type="checkbox"
                checked={prefs.ahead}
                onChange={e => change({ ahead: e.target.checked })}
              />
              Ler à frente: as notas somem quando o tempo chega nelas
            </label>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      {!study && (
        <div className="page-heading">
          <div>
            <span className="eyebrow">{fromBook ? 'PEÇA POR PEÇA' : 'UMA PARTITURA NOVA A CADA VEZ'}</span>
            <h1>Leitura à primeira vista</h1>
            <p>Olhe antes, toque e siga em frente.</p>
          </div>
          <button className="btn secondary" onClick={() => setHelp(true)}>
            <CircleHelp size={17} />
            Como treinar
          </button>
        </div>
      )}

      <fieldset className={`panel reading-setup ${study ? 'is-study' : ''}`} disabled={busy}>
        <legend className="sr-only">Exercício</legend>
        {!study && (
          <div className="hand-switch reading-source" role="group" aria-label="De onde vem a partitura">
            {(
              [
                ['generated', 'Gerada pelo app'],
                ['book', 'De um livro'],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                className={prefs.source === id ? 'active' : ''}
                aria-pressed={prefs.source === id}
                onClick={() => prefs.source !== id && change({ source: id }, true)}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        {work && piece ? (
          <PassagePicker
            plan={work.plan}
            piece={piece}
            problem={problem}
            progress={progress}
            onOpen={study.onOpen}
            onNotes={work.onNotes}
          />
        ) : scales && piece ? (
          <ScaleStudies piece={piece} choices={scales.choices} progress={progress} onOpen={study.onOpen} />
        ) : study && piece ? (
          <StudyPicker
            book={study.book}
            piece={piece}
            problem={problem}
            progress={progress}
            onOpen={study.onOpen}
            onRemove={study.onRemove}
          />
        ) : fromBook ? (
          books && (
            <BookPicker
              books={books}
              book={book}
              exercise={printed}
              problem={problem}
              progress={progress}
              busy={busy}
              onOpen={openPiece}
              notify={notify}
            />
          )
        ) : (
          <div className="reading-level">
            <Field label="Nível">
              <select
                value={prefs.level}
                onChange={e => change({ level: Number(e.target.value), bpm: null }, true)}
              >
                {levels.map(l => (
                  <option key={l.level} value={l.level}>
                    {l.level} · {l.title}
                  </option>
                ))}
              </select>
            </Field>
            <p className="hint">{spec.summary}</p>
          </div>
        )}
        <Choice
          label="Ritmo"
          value={prefs.mode}
          options={
            work
              ? [
                  ['free', 'Livre'],
                  ['wait', 'Nota por nota'],
                  ['tempo', 'Com metrônomo'],
                ]
              : [
                  ['wait', 'No meu tempo'],
                  ['tempo', 'Com metrônomo'],
                ]
          }
          onChange={mode => change({ mode })}
          hint={
            prefs.mode === 'tempo'
              ? 'O pulso não espera: notas e tempo são conferidos.'
              : prefs.input === 'self'
                ? 'Toque sem pulso e avalie no fim.'
                : prefs.mode === 'free'
                  ? `Toque no seu andamento${
                      exercise?.printed?.measures.some(m => m.repeatTo) ? ', com ou sem as repetições' : ''
                    }. O app acompanha sem interromper e mostra tudo no fim.`
                  : 'A partitura espera você acertar cada nota.'
          }
        />
        <Choice
          label="Conferir com"
          value={prefs.input}
          options={[
            ['midi', 'Piano MIDI'],
            ['screen', 'Teclado na tela'],
            ['self', 'Eu mesmo avalio'],
          ]}
          onChange={input => change({ input })}
          hint={
            prefs.input === 'midi'
              ? 'Piano digital ou teclado ligado por USB ou Bluetooth.'
              : prefs.input === 'screen'
                ? 'Toque nas teclas desenhadas abaixo da partitura.'
                : 'Para piano acústico: toque, ouça a referência e dê sua nota.'
          }
        />
        {byMidi && <MidiPanel midi={midi} />}
        {study ? (
          <div className="reading-custom">{fields}</div>
        ) : (
          <details className="reading-custom">
            <summary>Personalizar exercício{custom && ' · alterado'}</summary>
            {fields}
          </details>
        )}
      </fieldset>

      {(!fromBook || printed) && (
        <section
          ref={stage}
          className="panel reading-stage"
          aria-label="Partitura"
          data-seed={seed}
          data-phase={phase}
        >
          <div className="reading-bar">
            <div className="reading-actions">
              {concludes && (
                <button type="button" className="btn" onClick={conclude}>
                  <Check size={17} />
                  Terminei
                </button>
              )}
              <button type="button" className={`btn reading-main ${busy ? 'secondary' : ''}`} onClick={main}>
                {busy ? (
                  <Square size={15} />
                ) : phase === 'done' ? (
                  repeats ? (
                    <RotateCcw size={16} />
                  ) : (
                    <SkipForward size={17} />
                  )
                ) : (
                  <Play size={17} />
                )}
                {busy
                  ? concludes && work
                    ? 'Cancelar'
                    : 'Parar'
                  : phase !== 'done'
                    ? 'Começar'
                    : repeats
                      ? 'Repetir'
                      : followingText}
              </button>
              {phase === 'ready' && !printed && (
                <button type="button" className="btn secondary" onClick={() => open(prefs)}>
                  <Shuffle size={16} />
                  Trocar
                </button>
              )}
              {phase === 'running' && prefs.mode === 'wait' && prefs.input !== 'self' && (
                <button type="button" className="btn secondary" onClick={hint}>
                  <Lightbulb size={16} />
                  Dica
                </button>
              )}
              {phase === 'done' && (
                <>
                  {!repeats && (
                    <button type="button" className="btn secondary" onClick={repeat}>
                      <RotateCcw size={16} />
                      Repetir
                    </button>
                  )}
                  {repeats && canFollow && (
                    <button type="button" className="btn secondary" onClick={following}>
                      <SkipForward size={16} />
                      {followingText}
                    </button>
                  )}
                  <button type="button" className="btn secondary" aria-pressed={listening} onClick={listen}>
                    {listening ? <Square size={15} /> : <Volume2 size={17} />}
                    {listening ? 'Parar som' : 'Ouvir'}
                  </button>
                  <label className="reading-names">
                    <input type="checkbox" checked={names} onChange={e => setNames(e.target.checked)} />
                    Nomes das notas
                  </label>
                </>
              )}
            </div>
            <p className="reading-message" role="status">
              {count !== null
                ? ''
                : message ||
                  (phase === 'ready'
                    ? work
                      ? isWhole
                        ? 'Toque do começo ao fim. Se errar, siga em frente ou volte: faz parte.'
                        : 'Comece devagar, no andamento em que todas as notas saem.'
                      : turn > 1
                        ? `${turn}ª vez ${scales ? 'nesta escala' : study ? 'neste estudo' : printed ? 'nesta peça' : 'neste exercício'}.`
                        : study
                          ? 'Antes de tocar: dedilhado, posição das mãos e um andamento em que tudo saia igual.'
                          : 'Antes de tocar: armadura, compasso, posição das mãos e o trecho mais difícil.'
                    : phase === 'done' && !outcome
                      ? isWhole
                        ? ''
                        : 'Como foi?'
                      : '')}
            </p>
            {count !== null && (
              <span className="reading-count" aria-hidden="true">
                {count}
              </span>
            )}
          </div>

          {printed && (
            <div className="reading-title">
              <h2>
                {!scales && !work && `${piece?.number} · `}
                {printed.printed.title}
              </h2>
              <p className="hint">
                {[
                  book && tempoText(book, printed.printed.number),
                  tempo &&
                    (beat === printed.printed.beat
                      ? `aqui ${bpm} BPM`
                      : `aqui ${figures[beat === 6 ? 'q.' : beat === 4 ? 'q' : 'e']} = ${pulseBpm}`),
                  prefs.mode !== 'free' &&
                    (printed.printed.measures.some(m => m.ending)
                      ? 'toque direto, sem as repetições: a casa 1 e depois a 2'
                      : printed.printed.measures.some(m => m.repeatTo) && 'toque direto, sem as repetições'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          )}
          <ScoreSheet
            exercise={exercise}
            label={`${work ? 'Peça' : scales ? 'Escala' : study ? 'Estudo' : 'Exercício de leitura'}: ${describe(exercise, !!scales || !!work)}`}
            statuses={marks.statuses}
            extras={phase === 'done' ? marks.extras : null}
            cursor={cursor}
            covered={prefs.ahead && tempo && phase === 'running' ? cursor : null}
            named={names && phase === 'done' ? 'all' : hinted.size ? hinted : null}
            numbered={!!work}
            passages={isWhole && !busy ? (outcome?.piece?.passages ?? work.plan.passages) : undefined}
          />

          {prefs.input === 'screen' && (
            <PianoKeys
              low={range[0]}
              high={range[1]}
              hint={hintKeys}
              onPress={(key, time) => {
                playTone(openAudio(), key);
                press(key, time);
              }}
            />
          )}
          {phase === 'done' && outcome && (
            <Outcome
              {...outcome}
              summary={describe(exercise, !!scales || !!work)}
              figure={figureOf(figure)}
              tempo={tempo}
              study={!!study}
            />
          )}
          {phase === 'done' && outcome?.piece && study && (
            <Diagnosis {...outcome.piece} onOpen={study.onOpen} />
          )}
          {selfDone && isWhole && (
            <BarPicker
              key={attempt}
              bars={[...new Set(barNumbers(exercise))]}
              onDone={passages => evaluate({ passages })}
            />
          )}
          {selfDone && !isWhole && (
            <SelfRating
              key={`${seed}.${attempt}`}
              summary={describe(exercise, !!scales || !!work)}
              onRate={rating => evaluate({ rating })}
            />
          )}
        </section>
      )}

      {printed && (
        <PaceHistory
          title={nameOf(printed.printed, !!scales || !!work)}
          figure={figureOf(figure)}
          measured={measured}
        />
      )}
      {!study && (
        <ReadingProgress
          readings={readings}
          level={fromBook ? null : prefs.level}
          busy={busy}
          onLevel={level => change({ level, bpm: null }, true)}
        />
      )}
      {help && <Help onClose={() => setHelp(false)} />}
    </>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  hint: string;
}) {
  return (
    <div className="reading-choice" role="group" aria-label={label}>
      <span className="reading-choice-label" aria-hidden="true">
        {label}
      </span>
      <div className="hand-switch">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            className={value === id ? 'active' : ''}
            aria-pressed={value === id}
            onClick={() => value !== id && onChange(id)}
          >
            {text}
          </button>
        ))}
      </div>
      <p className="hint">{hint}</p>
    </div>
  );
}

const midiText: Record<Exclude<MidiStatus['state'], 'ready'>, string> = {
  idle: 'Ligue o piano ao computador e conecte. O navegador pede sua permissão uma vez.',
  requesting: 'Aguardando a permissão do navegador…',
  unsupported:
    'Este navegador não lê MIDI. Use Chrome, Edge ou Firefox no computador, ou Chrome no Android. O iPad ainda não oferece esse acesso.',
  insecure:
    'O MIDI só funciona em endereço seguro. No computador, abra o Compasso por http://127.0.0.1; em outros aparelhos, por https.',
  denied: 'O acesso ao MIDI está bloqueado. Libere nas permissões do site, ao lado do endereço, e reconecte.',
  failed: 'Não foi possível abrir o MIDI. Feche outros programas que usam o piano e tente de novo.',
};
function MidiPanel({ midi }: { midi: MidiStatus }) {
  const connected = midi.state === 'ready' && midi.inputs.length > 0;
  const canConnect = ['idle', 'denied', 'failed'].includes(midi.state);
  return (
    <div className={`reading-midi ${connected ? 'connected' : ''}`}>
      <Usb size={18} aria-hidden="true" />
      <p role="status">
        {midi.state !== 'ready' ? (
          midiText[midi.state]
        ) : connected ? (
          <>
            <strong>{midi.inputs.join(', ')}</strong>{' '}
            {midi.lastNote === null
              ? 'conectado. Toque uma tecla para testar.'
              : `conectado. Última tecla: ${midiLabel(midi.lastNote)}.`}
          </>
        ) : (
          'Nenhum piano encontrado. Ligue o piano e o cabo: ele aparece aqui sozinho.'
        )}
      </p>
      {canConnect && (
        <button type="button" className="btn small" onClick={() => void connectMidi()}>
          Conectar piano
        </button>
      )}
    </div>
  );
}

function Outcome({
  result,
  insight,
  summary,
  attempt,
  timing,
  before,
  figure,
  tempo,
  study,
}: Finished & {
  /** What was played, in a line. */
  summary: string;
  figure: string;
  tempo: boolean;
  study: boolean;
}) {
  const rows = (
    [
      [
        'right',
        result.right,
        `${result.right === 1 ? 'nota certa' : 'notas certas'} ${tempo ? 'no tempo' : 'de primeira'}`,
      ],
      ['fixed', result.fixed, result.fixed === 1 ? 'corrigida' : 'corrigidas'],
      ['early', result.early, result.early === 1 ? 'adiantada' : 'adiantadas'],
      ['late', result.late, result.late === 1 ? 'atrasada' : 'atrasadas'],
      ['missed', result.missed, result.missed === 1 ? 'não tocada' : 'não tocadas'],
    ] as const
  ).filter(([status, n]) => n || status === 'right');
  return (
    <div className="reading-outcome">
      <p className="reading-score-number">
        <strong>{result.score}%</strong>
        <span>{attempt === 1 && !study ? 'à primeira vista' : `na ${attempt}ª vez`}</span>
      </p>
      <div className="grow">
        <ul className="reading-counts">
          {rows.map(([status, n, text]) => (
            <li key={status}>
              <MarkIcon status={status} />
              {n} {text}
            </li>
          ))}
          {result.extra > 0 && (
            <li>
              <span className="extra-sign">Dó</span>
              {plural(result.extra, 'tecla errada', 'teclas erradas')}
            </li>
          )}
        </ul>
        <p>{insight}</p>
        {timing !== undefined && <Pace timing={timing} figure={figure} before={before} />}
        <p className="hint">{summary}.</p>
      </div>
    </div>
  );
}

function SelfRating({ summary, onRate }: { summary: string; onRate: (rating: Rating) => void }) {
  const [rated, setRated] = useState<Rating | null>(null);
  return (
    <div className="reading-self">
      <p>
        Use <strong>Ouvir</strong> para comparar com o que você tocou. {summary}.
      </p>
      <div className="rating-buttons" role="group" aria-label="Como foi a leitura?">
        {(Object.keys(ratingLabels) as Rating[]).map(rating => (
          <button
            key={rating}
            type="button"
            className={`rating-${rating} ${rated === rating ? 'selected' : ''}`}
            aria-pressed={rated === rating}
            disabled={rated !== null && rated !== rating}
            onClick={() => {
              if (rated) return;
              setRated(rating);
              onRate(rating);
            }}
          >
            {ratingLabels[rating]}
          </button>
        ))}
      </div>
    </div>
  );
}

function ReadingProgress({
  readings,
  level,
  busy,
  onLevel,
}: {
  readings: Reading[] | undefined;
  /** null while reading a book, which has no levels. */
  level: number | null;
  busy: boolean;
  onLevel: (level: number) => void;
}) {
  if (!readings?.length) return null;
  const today = localDay();
  const done = readings.filter(r => dayOf(r.createdAt) === today).length;
  const mean = level === null ? null : recentMean(readings, level),
    advice = level === null ? null : levelAdvice(readings, level);
  const next = (level ?? 0) + (advice === 'up' ? 1 : -1);
  return (
    <section className="panel reading-progress" aria-labelledby="leitura-progresso">
      <div className="section-heading">
        <h2 id="leitura-progresso">Suas leituras</h2>
        <span className="hint">
          Hoje: {plural(done, 'exercício', 'exercícios')}
          {mean !== null && ` · Nível ${level}: ${mean}% de média nas últimas leituras`}
        </span>
      </div>
      {advice && (
        <div className="reading-advice">
          <p>
            {advice === 'up'
              ? `O nível ${level} está seguro: suas três últimas leituras passaram de 80%.`
              : `O nível ${level} está pesado agora. Ler com folga também é treino.`}
          </p>
          <button type="button" className="btn small" disabled={busy} onClick={() => onLevel(next)}>
            {advice === 'up' ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
            Ir para o nível {next}
          </button>
        </div>
      )}
      <ul className="reading-history">
        {readings.slice(0, 6).map(r => {
          const score = readingScore(r);
          return (
            <li key={r.id}>
              <strong>
                {r.score !== undefined ? `${r.score}%` : r.rating ? ratingLabels[r.rating] : '—'}
              </strong>
              <span className="reading-meter" aria-hidden="true">
                <i style={{ width: `${score ?? 0}%` }} />
              </span>
              <span>
                {r.piece ? `${pieceNumber(r.piece)} · ${r.title ?? 'Peça de livro'}` : `Nível ${r.level}`}
                {r.key && ` · ${keyName(r.key)}`} · {r.meter}
                {r.bpm ? ` · ${r.bpm} BPM` : r.playedBpm ? ` · ≈ ${r.playedBpm} BPM` : ''}
                {r.attempt > 1 ? ` · ${r.attempt}ª vez` : ''}
              </span>
              <span className="hint">{relativeDay(r.createdAt, today)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Como treinar a leitura" onClose={onClose} wide>
      <ol className="reading-tips">
        <li>
          <strong>Olhe antes de tocar.</strong> Armadura, fórmula de compasso, posição das mãos, saltos e o
          ritmo mais difícil.
        </li>
        <li>
          <strong>Leia à frente.</strong> Leitores experientes olham várias notas adiante da que estão
          tocando. A opção “Ler à frente” treina isso.
        </li>
        <li>
          <strong>Prefira exercícios novos.</strong> Repetir ajuda a corrigir, mas só a primeira vez é
          leitura. Só ela conta para a sugestão de nível.
        </li>
        <li>
          <strong>Escolha um nível confortável.</strong> Acima de 90% em três leituras, o app sugere subir.
        </li>
        <li>
          <strong>Num livro, siga a ordem.</strong> As peças já vêm da mais fácil para a mais difícil. Se uma
          travar, leia uma mão de cada vez ou mais devagar, em “Personalizar exercício”.
        </li>
      </ol>
      <h3>Níveis</h3>
      <ol className="reading-levels">
        {levels.map(l => (
          <li key={l.level}>
            <strong>{l.title}.</strong> {l.summary}
          </li>
        ))}
      </ol>
      <p className="hint">
        Os níveis são do Compasso e não equivalem a graus de exames. O tempo de leitura entra em Evolução, nas
        metas e nos desafios.
      </p>
    </Modal>
  );
}
