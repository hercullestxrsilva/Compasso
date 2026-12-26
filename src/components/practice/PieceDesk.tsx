import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import type { Piece, Segment } from '../../domain';
import {
  ensureSegment,
  passageEntry,
  pieceBook,
  pieceBookId,
  planOf,
  rangeNumber,
  startingBpm,
  wholeEntry,
  WHOLE,
} from '../../practice/piece-study';
import { pieceTarget } from '../../practice/setup';
import { exerciseOf } from '../../sightreading/book';
import { errorText, type Notify } from '../common';
import SightReading from '../SightReading';
// The chips of the passages are the ones of Aquecimento.
import '../../styles/warmups.css';
import '../../styles/piece-desk.css';

/** A piece of the repertoire on the desk that checks the notes: whole, or one of its passages. */
export default function PieceDesk({
  piece,
  segment,
  range,
  onSelect,
  onNotes,
  notify,
}: {
  piece: Piece;
  /** The trecho on the desk, with its bars; the whole piece without it. */
  segment?: Segment;
  range: { from: number; to: number } | null;
  onSelect: (target: string) => void;
  onNotes: () => void;
  notify: Notify;
}) {
  const { id, title, composer } = piece,
    notes = piece.notes!;
  const bookId = pieceBookId(id);
  const readings = useLiveQuery(() => db.readings.filter(r => r.book === bookId).toArray(), [bookId]);
  // Results arrive while the page is on screen: its notes stay the same object, so it is not drawn again.
  const whole = useMemo(() => wholeEntry(notes, title), [notes, title]);
  /** Results of other notes that the piece had before say nothing about these. */
  const bars = useMemo(() => exerciseOf(whole).bars, [whole]);
  const plan = useMemo(() => planOf(readings ?? [], bars), [readings, bars]);
  const number = range ? rangeNumber(range) : WHOLE;
  const numbers = [...new Set([...plan.passages.map(p => p.number), ...(range ? [number] : [])])].join(' ');
  const book = useMemo(() => {
    const parts = numbers.split(' ').filter(Boolean);
    return pieceBook({ id, title, composer }, [
      whole,
      ...parts.map(part => {
        const [from, to = from] = part.split('-').map(Number);
        return passageEntry(notes, { from, to });
      }),
    ]);
  }, [id, title, composer, notes, whole, numbers]);

  const open = async (next: string) => {
    if (next === WHOLE) return onSelect(pieceTarget(id));
    try {
      const [from, to = from] = next.split('-').map(Number);
      const score = await db.scores.where('pieceId').equals(id).first();
      // The plan may be older than the run on screen: the newest one is in the table.
      const latest = planOf(await db.readings.filter(r => r.book === bookId).toArray(), bars);
      onSelect(
        await ensureSegment(
          id,
          { from, to },
          {
            why: latest.passages.find(p => p.number === next)?.why,
            bpm: startingBpm(latest, next),
            scoreId: score?.id,
          },
        ),
      );
    } catch (error) {
      notify(`Não foi possível abrir o trecho. ${errorText(error)}`, 'error');
    }
  };
  if (!readings) return null;
  return (
    <SightReading
      study={{
        book,
        number,
        onOpen: next => void open(next),
        piece: { plan, session: { pieceId: id, segmentId: segment?.id }, onNotes },
      }}
      notify={notify}
    />
  );
}
