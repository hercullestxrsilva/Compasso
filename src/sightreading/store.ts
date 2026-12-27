import { db } from '../db';
import { defaultConfig, now, uid, type Session } from '../domain';
import { plural } from '../practice/stats';
import { SCALE_BOOK } from '../warmups/scale-book';
import { readingScore, type Reading } from './model';

export const SESSION_TITLE = 'Leitura à primeira vista';
/** Exercises closer than this belong to the same sitting, and to one session in Evolução. */
const SITTING_MS = 15 * 60 * 1000;
/** The summary the app writes; a note edited by the student is left alone. */
const autoNote =
  /^(Nível \d+ · \d+ exercícios?|\d+ exercícios? de harmonia|\d+ peças? de livro|\d+ (estudo|escala)s?|\d+ (vez|vezes) com o piano)(, \d+% em média)?$/;

/** Named after the last exercise: its level, the pieces of a book, the studies of a technique book, the scales… */
function sittingNote(readings: Reading[]) {
  const { level, use, book } = readings[0];
  const scores = readings.map(readingScore).filter(score => score !== undefined);
  const mean = scores.length ? Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null;
  const what = level
    ? `Nível ${level} · ${plural(readings.length, 'exercício', 'exercícios')}`
    : book === SCALE_BOOK
      ? plural(readings.length, 'escala', 'escalas')
      : use === 'piece'
        ? `${plural(readings.length, 'vez', 'vezes')} com o piano`
        : use === 'harmony'
          ? `${plural(readings.length, 'exercício', 'exercícios')} de harmonia`
          : use
            ? plural(readings.length, 'estudo', 'estudos')
            : `${plural(readings.length, 'peça', 'peças')} de livro`;
  return `${what}${mean === null ? '' : `, ${mean}% em média`}`;
}

/** The piece of the repertoire, and its passage, that a session belongs to. */
export type SessionOf = Pick<Session, 'pieceId' | 'segmentId'>;

/**
 * Adds the time of an exercise to the practice history, so it counts for goals and challenges, and the result
 * when it was finished. A sitting is a single session, however many exercises it has.
 */
export async function recordReading(
  seconds: number,
  startedAt: string,
  hand: Session['hand'],
  result?: Omit<Reading, 'id' | 'sessionId' | 'createdAt' | 'seconds'>,
  title = SESSION_TITLE,
  of: SessionOf = {},
) {
  const kind = of.segmentId ? 'segment' : of.pieceId ? 'piece' : 'free';
  if (seconds < 1 && !result) return;
  await db.transaction('rw', [db.sessions, db.readings], async () => {
    const endedAt = now();
    const recent = await db.sessions
      .where('startedAt')
      .above(new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString())
      .filter(
        s =>
          s.kind === kind &&
          s.title === title &&
          s.pieceId === of.pieceId &&
          s.segmentId === of.segmentId &&
          Date.parse(startedAt) - Date.parse(s.endedAt) < SITTING_MS,
      )
      .last();
    const session: Session = recent ?? {
      id: uid(),
      kind,
      title,
      ...of,
      hand,
      // Not a metronome cycle: no tempo is attributed to the session.
      config: { ...defaultConfig, metronome: false, mode: 'seconds', repetitions: 1, seconds: 60 },
      startedAt,
      endedAt,
      activeSeconds: 0,
      completedRepetitions: 0,
      note: '',
      completed: true,
    };
    if (result)
      await db.readings.add({ ...result, id: uid(), sessionId: session.id, createdAt: endedAt, seconds });
    const readings = (await db.readings.orderBy('createdAt').reverse().limit(200).toArray()).filter(
      r => r.sessionId === session.id,
    );
    await db.sessions.put({
      ...session,
      hand: session.hand === hand ? hand : 'both',
      endedAt,
      activeSeconds: session.activeSeconds + seconds,
      completedRepetitions: readings.length,
      note:
        readings.length && (!session.note || autoNote.test(session.note))
          ? sittingNote(readings)
          : session.note,
    });
  });
}
