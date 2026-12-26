import 'fake-indexeddb/auto';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupTables, makeBackupZip, openBackup } from '../src/backup';
import { db } from '../src/db';
import { addWithNotes, ensureSegment, pieceBookId, WHOLE } from '../src/practice/piece-study';
import { formatRoute, parseRoute } from '../src/router';
import { includedPieces } from '../src/sightreading/included';
import { levelAdvice, readingScore, recentMean, type Reading } from '../src/sightreading/model';
import { noteOn } from '../src/sightreading/midi';
import { defaultPrefs, levelBpm, parsePrefs } from '../src/sightreading/prefs';
import { recordReading, SESSION_TITLE } from '../src/sightreading/store';

const clear = async () => {
  for (const table of backupTables) await db.table(table).clear();
};
afterEach(async () => {
  vi.useRealTimers();
  await clear();
});

const result = {
  level: 3,
  key: 'Am',
  meter: '3/4',
  bars: 4,
  hands: 'both',
  mode: 'wait',
  input: 'midi',
  attempt: 1,
  score: 80,
} as const;
const reading = (patch: Partial<Reading>): Reading => ({
  ...result,
  id: 'r',
  createdAt: '2026-12-25',
  seconds: 30,
  ...patch,
});

describe('recordReading', () => {
  it('keeps one session per sitting and a new one after a pause', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T10:00:00Z') });
    await recordReading(40, '2026-12-25T09:59:20.000Z', 'both', result);
    vi.setSystemTime(new Date('2026-12-25T10:05:00Z'));
    await recordReading(50, '2026-12-25T10:04:10.000Z', 'right', { ...result, score: 90 });
    // Stopped half way: only the time counts.
    vi.setSystemTime(new Date('2026-12-25T10:06:00Z'));
    await recordReading(20, '2026-12-25T10:05:40.000Z', 'both');
    const [session, ...others] = await db.sessions.toArray();
    expect(others).toEqual([]);
    expect(session).toMatchObject({
      title: SESSION_TITLE,
      kind: 'free',
      hand: 'both',
      activeSeconds: 110,
      completedRepetitions: 2,
      startedAt: '2026-12-25T09:59:20.000Z',
      note: 'Nível 3 · 2 exercícios, 85% em média',
    });
    expect((await db.readings.toArray()).every(r => r.sessionId === session.id)).toBe(true);

    vi.setSystemTime(new Date('2026-12-25T11:00:00Z'));
    await recordReading(30, '2026-12-25T10:59:30.000Z', 'left', result);
    expect(await db.sessions.count()).toBe(2);
  });

  it('leaves a note written by the student alone and ignores an empty try', async () => {
    await recordReading(0.2, new Date().toISOString(), 'both');
    expect(await db.sessions.count()).toBe(0);
    await recordReading(30, new Date().toISOString(), 'both', result);
    await db.sessions.toCollection().modify({ note: 'Difícil hoje' });
    await recordReading(30, new Date().toISOString(), 'both', result);
    expect((await db.sessions.toArray())[0]).toMatchObject({ note: 'Difícil hoje', completedRepetitions: 2 });
  });
});

it('travels in the backup, and backups from before still open', async () => {
  await recordReading(30, new Date().toISOString(), 'both', result);
  const { blob, summary } = await makeBackupZip();
  expect(summary.readings).toBe(1);
  await clear();
  await (await openBackup(blob)).apply();
  expect(await db.readings.toArray()).toMatchObject([{ key: 'Am', score: 80 }]);

  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
  delete manifest.tables.readings;
  files['manifest.json'] = strToU8(JSON.stringify(manifest));
  await (await openBackup(new Blob([zipSync(files)]))).apply();
  expect(await db.readings.count()).toBe(0);
  expect(await db.sessions.count()).toBe(1);
});

it('a piece of the repertoire keeps its time, its notes and its bars, whole and by passage', async () => {
  const { notes } = includedPieces[0];
  const pieceId = await addWithNotes('Prelúdio', 'Bach', notes);
  const played = {
    ...result,
    level: undefined,
    use: 'piece',
    mode: 'free',
    book: pieceBookId(pieceId),
  } as const;
  const passages = [{ from: 5, to: 6, why: '1 parada' }];
  const at = new Date().toISOString();
  await recordReading(60, at, 'both', { ...played, piece: WHOLE, perBar: [90, null], passages }, 'Inteira', {
    pieceId,
  });
  const segmentId = await ensureSegment(pieceId, passages[0], { why: passages[0].why, bpm: 50 });
  // The same bars again, also when the student wrote them in another way: the same trecho.
  await db.segments.update(segmentId, { measures: 'c. 5 a 6' });
  expect(await ensureSegment(pieceId, passages[0])).toBe(segmentId);
  for (const score of [80, 90])
    await recordReading(20, at, 'both', { ...played, piece: '5-6', score }, 'Trecho', { pieceId, segmentId });
  // The rest of the app keeps its own sessions.
  await recordReading(10, at, 'both', result);

  const { blob } = await makeBackupZip();
  await clear();
  await (await openBackup(blob)).apply();
  expect(await db.pieces.toArray()).toMatchObject([{ id: pieceId, title: 'Prelúdio', notes }]);
  expect(await db.segments.toArray()).toMatchObject([{ title: 'Compassos 5 e 6', bpm: 50, pieceId }]);
  expect((await db.readings.toArray()).find(r => r.passages)).toMatchObject({ perBar: [90, null], passages });
  const sessions = (await db.sessions.toArray()).map(s => [
    s.kind,
    s.pieceId,
    s.segmentId,
    s.activeSeconds,
    s.note,
  ]);
  expect(sessions).toHaveLength(3);
  expect(sessions).toContainEqual(['piece', pieceId, undefined, 60, '1 vez com o piano, 80% em média']);
  expect(sessions).toContainEqual(['segment', pieceId, segmentId, 40, '2 vezes com o piano, 85% em média']);
});

describe('level advice', () => {
  const of = (...scores: number[]) => scores.map(score => reading({ score }));
  it('needs three first readings of the level', () => {
    expect(levelAdvice(of(100, 100), 3)).toBeNull();
    expect(levelAdvice(of(100, 95, 90), 3)).toBe('up');
    expect(levelAdvice(of(100, 100, 75), 3)).toBeNull();
    expect(levelAdvice(of(50, 40, 60), 3)).toBe('down');
    expect(levelAdvice(of(70, 75, 80), 3)).toBeNull();
    // Repetitions and other levels say nothing about this one.
    expect(levelAdvice([...of(100, 95), reading({ score: 100, attempt: 2 })], 3)).toBeNull();
    expect(levelAdvice(of(100, 95, 90), 4)).toBeNull();
  });
  it('stays inside the levels and accepts the student’s own evaluation', () => {
    const at = (level: number, score: number) => [1, 2, 3].map(() => reading({ level, score }));
    expect(levelAdvice(at(10, 100), 10)).toBeNull();
    expect(levelAdvice(at(1, 0), 1)).toBeNull();
    const own = [1, 2, 3].map(() => reading({ score: undefined, rating: 'comfortable' }));
    expect(readingScore(own[0])).toBe(95);
    expect(levelAdvice(own, 3)).toBe('up');
    expect(recentMean(own, 3)).toBe(95);
    expect(recentMean([], 3)).toBeNull();
  });
});

it('reads note-on messages only', () => {
  expect(noteOn([0x90, 60, 80])).toBe(60);
  expect(noteOn([0x93, 61, 1])).toBe(61);
  expect(noteOn([0x90, 60, 0])).toBeNull();
  expect(noteOn([0x80, 60, 64])).toBeNull();
  expect(noteOn([0xb0, 64, 127])).toBeNull();
  expect(noteOn([0xfe])).toBeNull();
  expect(noteOn(null)).toBeNull();
});

it('repairs saved settings one field at a time', () => {
  expect(parsePrefs(null)).toEqual(defaultPrefs);
  expect(parsePrefs('nada')).toEqual(defaultPrefs);
  expect(parsePrefs('null')).toEqual(defaultPrefs);
  expect(parsePrefs(JSON.stringify({ level: 7, key: 'H', bpm: 999, mode: 'tempo', bars: 8 }))).toEqual({
    ...defaultPrefs,
    level: 7,
    mode: 'tempo',
    bars: 8,
  });
  // Only the pieces of Praticar can be followed freely.
  const free = JSON.stringify({ mode: 'free' });
  expect(parsePrefs(free).mode).toBe('wait');
  expect(parsePrefs(free, { ...defaultPrefs, mode: 'free' }).mode).toBe('free');
  expect(levelBpm(7, '6/8')).toBeLessThan(levelBpm(7, '4/4'));
});

it('has its own address', () => {
  expect(parseRoute('#/leitura')).toEqual({ view: 'reading' });
  expect(formatRoute({ view: 'reading' })).toBe('#/leitura');
});
