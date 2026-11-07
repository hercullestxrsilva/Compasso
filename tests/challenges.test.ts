import { describe, expect, it } from 'vitest';
import { defaultConfig, type Session } from '../src/domain';
import {
  challengeCalendar,
  challengeDay,
  challengeSchema,
  sessionEntries,
  standings,
  type Challenge,
  type StudyEntry,
} from '../src/challenges/model';

const rules: Challenge = {
  id: 'challenge',
  title: '7 dias ao piano',
  description: '',
  startsOn: '2026-10-01',
  endsOn: '2026-10-07',
  metric: 'days',
  target: 5,
  minDailyMinutes: 10,
  dailyCapMinutes: 45,
  timeZone: 'America/Sao_Paulo',
  createdAt: '2026-10-01',
  archived: false,
};
const people = [
  { id: 'a', name: 'Ana' },
  { id: 'b', name: 'Bruno' },
  { id: 'c', name: 'Carla' },
];
const entry = (id: string, seconds: number, overrides: Partial<StudyEntry> = {}): StudyEntry => ({
  id,
  seconds,
  participantId: 'a',
  day: '2026-10-01',
  source: 'session',
  note: '',
  ...overrides,
});
const session = (overrides: Partial<Session> = {}): Session => ({
  id: 's',
  title: 'Estudo',
  hand: 'both',
  config: defaultConfig,
  startedAt: '2026-10-02T02:55:00Z',
  endedAt: '2026-10-02T03:10:00Z',
  activeSeconds: 600,
  completedRepetitions: 1,
  note: '',
  completed: true,
  ...overrides,
});

describe('fair piano challenge scoring', () => {
  it('sums short sessions but counts a day only once, including manual studies', () => {
    const result = standings(
      rules,
      people,
      [
        entry('1', 300),
        entry('2', 300, { source: 'manual' }),
        entry('3', 1800),
        entry('4', 599, { day: '2026-10-02' }),
      ],
      '2026-10-07',
    );
    expect(result[0]).toMatchObject({ activeDays: 1, score: 1, minutes: 49 });
  });
  it('caps minutes per day after summing seconds, without borrowing time across days', () => {
    const [person] = standings(
      { ...rules, metric: 'minutes', target: 120 },
      people,
      [entry('1', 3600), entry('2', 59, { day: '2026-10-02' }), entry('3', 1, { day: '2026-10-02' })],
      '2026-10-07',
    );
    expect(person.score).toBe(46);
    expect(person.days.get('2026-10-01')).toBe(3600);
  });
  it('ignores duplicates, withdrawals, future, invalid duration and out-of-period records', () => {
    const result = standings(
      rules,
      people,
      [
        entry('1', 600),
        entry('1', 600),
        entry('2', 600, { day: '2026-09-30' }),
        entry('3', 600, { day: '2026-10-08' }),
        entry('4', 600, { day: '2026-10-03' }),
        entry('5', NaN),
        entry('6', -600),
        entry('7', 600, { day: '2026-10-02', withdrawn: true }),
      ],
      '2026-10-02',
    );
    expect(result[0].score).toBe(1);
    expect(result[0].minutes).toBe(10);
  });
  it('ties share a rank and matching ids belonging to different users do not collide', () => {
    const result = standings(
      rules,
      people,
      [entry('1', 600), entry('1', 600, { participantId: 'b' })],
      '2026-10-07',
    );
    expect(result.map(p => [p.id, p.rank, p.score])).toEqual([
      ['a', 1, 1],
      ['b', 1, 1],
      ['c', 3, 0],
    ]);
  });
  it('uses the fixed challenge timezone and attributes a session to its start day', () => {
    expect(challengeDay(new Date('2026-10-02T02:55:00Z'), rules.timeZone)).toBe('2026-10-01');
    expect(sessionEntries(rules, [session()], 'a', new Date('2026-10-03T00:00:00Z'))[0]).toMatchObject({
      day: '2026-10-01',
      seconds: 600,
    });
  });
  it('uses only active time, including partial sessions, and rejects invalid/future timestamps', () => {
    const entries = sessionEntries(
      rules,
      [
        session({ completed: false }),
        session({ id: 'empty', activeSeconds: 0 }),
        session({ id: 'invalid', startedAt: 'bad' }),
        session({ id: 'future', startedAt: '2026-10-04T10:00:00Z' }),
      ],
      'a',
      new Date('2026-10-03T00:00:00Z'),
    );
    expect(entries.map(e => [e.id, e.seconds])).toEqual([['s', 600]]);
  });
  it('validates real dates, feasible goals, timezones and daily limits', () => {
    expect(challengeSchema.safeParse(rules).success).toBe(true);
    for (const change of [
      { startsOn: '2026-02-30' },
      { target: 8 },
      { endsOn: '2026-09-30' },
      { timeZone: 'invalid' },
      { dailyCapMinutes: 5 },
      { endsOn: '2028-01-01' },
    ])
      expect(challengeSchema.safeParse({ ...rules, ...change }).success).toBe(false);
    expect(challengeSchema.safeParse({ ...rules, metric: 'minutes', target: 316 }).success).toBe(false);
  });
  it('keeps the calendar within the challenge and at most 28 days', () => {
    expect(challengeCalendar(rules, '2026-09-30')).toHaveLength(7);
    expect(challengeCalendar(rules, '2026-10-02')).toHaveLength(7);
    const long = challengeCalendar({ ...rules, endsOn: '2026-12-31' }, '2027-01-01');
    expect(long).toHaveLength(28);
    expect(long.at(-1)).toBe('2026-12-31');
  });
});
