import { z } from 'zod';
import type { Session } from '../domain';
import { addDays, daysBetween } from '../practice/stats';

export const calendarDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => {
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Data inválida.');
const timeZone = z
  .string()
  .max(100)
  .refine(value => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Fuso horário inválido.');
export const challengeSchema = z
  .object({
    id: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(100),
    description: z.string().max(1000),
    startsOn: calendarDay,
    endsOn: calendarDay,
    metric: z.enum(['days', 'minutes']),
    target: z.number().int().min(1).max(43920),
    minDailyMinutes: z.number().int().min(1).max(120),
    dailyCapMinutes: z.number().int().min(1).max(120),
    timeZone,
    createdAt: z.string(),
    archived: z.boolean(),
  })
  .refine(
    c => daysBetween(c.startsOn, c.endsOn) >= 0 && daysBetween(c.startsOn, c.endsOn) < 366,
    'Escolha um período de até 366 dias.',
  )
  .refine(c => c.dailyCapMinutes >= c.minDailyMinutes, 'O limite diário deve ser maior ou igual ao mínimo.')
  .refine(
    c => c.target <= (daysBetween(c.startsOn, c.endsOn) + 1) * (c.metric === 'days' ? 1 : c.dailyCapMinutes),
    'A meta precisa caber no período do desafio.',
  );
export type Challenge = z.infer<typeof challengeSchema>;
export const checkinSchema = z.object({
  id: z.string().min(1).max(100),
  challengeId: z.string().min(1).max(100),
  day: calendarDay,
  seconds: z.number().int().min(60).max(14400),
  note: z.string().trim().min(1).max(500),
  createdAt: z.string(),
});
export type Checkin = z.infer<typeof checkinSchema>;
export interface StudyEntry {
  id: string;
  participantId: string;
  day: string;
  seconds: number;
  source: 'session' | 'manual';
  note: string;
  withdrawn?: boolean;
}
export interface Participant {
  id: string;
  name: string;
}
export interface SharedChallenge extends Challenge {
  ownerId: string;
  inviteCode: string;
  participants: Participant[];
  entries: StudyEntry[];
}
export const sharedChallengesSchema = z.array(
  challengeSchema.and(
    z.object({
      ownerId: z.string().uuid(),
      inviteCode: z.string().regex(/^[A-Z0-9]{12}$/),
      participants: z.array(z.object({ id: z.string().uuid(), name: z.string().min(1).max(60) })),
      entries: z.array(
        z.object({
          id: z.string().uuid(),
          participantId: z.string().uuid(),
          day: calendarDay,
          seconds: z.number().int().min(1).max(86400),
          source: z.enum(['session', 'manual']),
          note: z.string().max(500),
          withdrawn: z.boolean(),
        }),
      ),
    }),
  ),
);
export const SELF = 'self';
/** Boundaries are the challenge's, even when members travel or use different devices. */
export function challengeDay(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (name: string) => parts.find(p => p.type === name)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function sessionEntries(
  challenge: Challenge,
  sessions: Session[],
  participantId = SELF,
  now = new Date(),
): StudyEntry[] {
  const today = challengeDay(now, challenge.timeZone);
  return sessions
    .filter(
      s =>
        Number.isFinite(Date.parse(s.startedAt)) &&
        new Date(s.startedAt) <= now &&
        Number.isFinite(s.activeSeconds) &&
        s.activeSeconds > 0,
    )
    .map(s => ({
      id: s.id,
      participantId,
      day: challengeDay(new Date(s.startedAt), challenge.timeZone),
      seconds: Math.min(86400, Math.floor(s.activeSeconds)),
      source: 'session' as const,
      note: s.note || s.intention || s.title,
    }))
    .filter(e => e.seconds > 0 && e.day >= challenge.startsOn && e.day <= challenge.endsOn && e.day <= today);
}
export function personalEntries(
  challenge: Challenge,
  sessions: Session[],
  checkins: Checkin[],
): StudyEntry[] {
  return [
    ...sessionEntries(challenge, sessions),
    ...checkins
      .filter(e => e.challengeId === challenge.id)
      .map(e => ({ ...e, participantId: SELF, source: 'manual' as const })),
  ];
}
/** Days count once; minutes have the same cap for everybody. Ties share a rank. */
export function standings(
  challenge: Challenge,
  participants: Participant[],
  entries: StudyEntry[],
  today: string,
) {
  const seen = new Set<string>();
  const totals = new Map<string, Map<string, number>>();
  for (const e of entries) {
    const key = `${e.participantId}:${e.source}:${e.id}`;
    if (
      e.withdrawn ||
      seen.has(key) ||
      !Number.isFinite(e.seconds) ||
      e.seconds <= 0 ||
      e.day < challenge.startsOn ||
      e.day > challenge.endsOn ||
      e.day > today
    )
      continue;
    seen.add(key);
    const days = totals.get(e.participantId) ?? new Map<string, number>();
    days.set(e.day, (days.get(e.day) ?? 0) + e.seconds);
    totals.set(e.participantId, days);
  }
  const rows = participants
    .map(person => {
      const days = totals.get(person.id) ?? new Map<string, number>();
      const activeDays = [...days.values()].filter(s => s >= challenge.minDailyMinutes * 60).length;
      const minutes = [...days.values()].reduce(
        (total, s) => total + Math.min(challenge.dailyCapMinutes, Math.floor(s / 60)),
        0,
      );
      return {
        ...person,
        days,
        activeDays,
        minutes,
        score: challenge.metric === 'days' ? activeDays : minutes,
        rank: 0,
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt-BR'));
  rows.forEach((r, i) => {
    r.rank = i && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1;
  });
  return rows;
}
export const challengeState = (c: Challenge, today: string) =>
  today < c.startsOn ? 'Em breve' : today > c.endsOn ? 'Encerrado' : 'Em andamento';
export const challengeUnit = (c: Challenge) => (c.metric === 'days' ? 'dias' : 'min');
export function challengeCalendar(c: Challenge, today: string) {
  // Include upcoming days so the whole first week is visible even before the first study.
  const firstWindowEnd = addDays(c.startsOn, Math.min(27, daysBetween(c.startsOn, c.endsOn)));
  const ahead = addDays(today, 6);
  const end = ahead < firstWindowEnd ? firstWindowEnd : ahead > c.endsOn ? c.endsOn : ahead;
  const start = addDays(end, -Math.min(27, daysBetween(c.startsOn, end)));
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => addDays(start, i));
}
