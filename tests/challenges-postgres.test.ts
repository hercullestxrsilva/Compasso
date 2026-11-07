import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sharedChallengesSchema, standings } from '../src/challenges/model';

// Execute the actual migration in PostgreSQL, with the same roles/auth identity contract as Supabase.
const pg = new PGlite();
const alice = '10000000-0000-4000-8000-000000000001',
  bob = '10000000-0000-4000-8000-000000000002',
  outsider = '10000000-0000-4000-8000-000000000003';
const challenge = '20000000-0000-4000-8000-000000000001';
const id = '30000000-0000-4000-8000-000000000001';
const id2 = '30000000-0000-4000-8000-000000000002';
const day = '2020-01-01';
const rules = {
  id: challenge,
  title: 'Estudar juntos',
  description: 'Mãos separadas',
  startsOn: day,
  endsOn: '2020-01-07',
  metric: 'days',
  target: 5,
  minDailyMinutes: 10,
  dailyCapMinutes: 45,
  timeZone: 'America/Sao_Paulo',
};
async function as(user: string, role = 'authenticated') {
  await pg.exec(`reset role; set role ${role}`);
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
}
async function snapshot() {
  const r = await pg.query<{ data: unknown }>('select public.piano_challenge_snapshot() as data');
  return sharedChallengesSchema.parse(r.rows[0].data);
}
async function publish(entries = [{ id, day, seconds: 600 }]) {
  return pg.query('select public.piano_challenge_publish($1,$2::jsonb)', [
    challenge,
    JSON.stringify(entries),
  ]);
}
async function join() {
  await as(alice);
  const code = (await snapshot())[0].inviteCode;
  await as(bob);
  await pg.query('select public.piano_challenge_join($1,$2)', [code.toLowerCase(), 'Bruno']);
}
beforeAll(async () => {
  await pg.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon;
    insert into auth.users values('${alice}'),('${bob}'),('${outsider}');`);
  await pg.exec(
    readFileSync(new URL('../supabase/migrations/003_piano_challenges.sql', import.meta.url), 'utf8'),
  );
}, 60_000);
beforeEach(async () => {
  await pg.exec('reset role; delete from public.piano_challenges;');
  await as(alice);
  await pg.query('select public.piano_challenge_create($1::jsonb,$2)', [JSON.stringify(rules), 'Ana']);
});
afterAll(async () => {
  await pg.close();
});

describe('shared challenge database and access boundaries', () => {
  it('creates, joins and shares real participants, with immutable rules and separate scores', async () => {
    await publish();
    await join();
    await publish([
      { id, day, seconds: 300 },
      { id: id2, day, seconds: 300 },
    ]);
    const [group] = await snapshot();
    expect(group.participants).toHaveLength(2);
    expect(group.entries).toHaveLength(3);
    expect(group.entries.every(e => e.note === '')).toBe(true);
    expect(standings(group, group.participants, group.entries, '2020-01-07').map(p => p.rank)).toEqual([
      1, 1,
    ]);
    await expect(pg.query('update public.piano_challenges set target=99')).rejects.toThrow(
      /permission denied/,
    );
  });
  it('is idempotent across devices and cannot resurrect a withdrawn entry', async () => {
    await publish();
    await publish();
    expect((await snapshot())[0].entries).toHaveLength(1);
    await publish([{ id: id2, day, seconds: 900 }]);
    expect((await snapshot())[0].entries).toHaveLength(2);
    await pg.query('select public.piano_challenge_withdraw($1,$2,$3)', [challenge, 'session', id]);
    await publish();
    const [group] = await snapshot();
    expect(group.entries.find(e => e.id === id)?.withdrawn).toBe(true);
    await join();
    expect((await snapshot())[0].entries.map(e => e.id)).toEqual([id2]);
  });
  it('rejects an entire invalid batch, future days and negative durations', async () => {
    await expect(
      publish([
        { id, day, seconds: 600 },
        { id: id2, day: '2020-01-08', seconds: 600 },
      ]),
    ).rejects.toThrow(/data/);
    expect((await snapshot())[0].entries).toHaveLength(0);
    await expect(publish([{ id, day, seconds: -1 }])).rejects.toThrow();
    await expect(publish([{ id, day: '2099-01-01', seconds: 600 }])).rejects.toThrow();
  });
  it('denies outsiders and anonymous users and closes direct table access', async () => {
    await as(outsider);
    expect(await snapshot()).toEqual([]);
    await expect(publish()).rejects.toThrow(/não participa/);
    await expect(pg.query('select * from public.piano_challenge_entries')).rejects.toThrow(
      /permission denied/,
    );
    await expect(pg.query('select public.piano_challenge_join($1,$2)', ['WRONG', 'Intruso'])).rejects.toThrow(
      /inválido/,
    );
    await as('', 'anon');
    await expect(snapshot()).rejects.toThrow(/permission denied/);
    await as('');
    await expect(
      pg.query('select public.piano_challenge_create($1::jsonb,$2)', [JSON.stringify(rules), 'Anon']),
    ).rejects.toThrow(/Entre/);
  });
  it('cannot spoof author or withdraw another participant entry', async () => {
    await publish();
    await join();
    await pg.query('select public.piano_challenge_manual($1,$2::jsonb)', [
      challenge,
      JSON.stringify({ id: id2, day, seconds: 600, note: 'Escalas', user_id: alice, participantId: alice }),
    ]);
    await pg.query('select public.piano_challenge_withdraw($1,$2,$3)', [challenge, 'session', id]);
    const [group] = await snapshot();
    expect(group.entries.find(e => e.id === id)?.withdrawn).toBe(false);
    expect(group.entries.find(e => e.id === id2)).toMatchObject({
      participantId: bob,
      note: 'Escalas',
      source: 'manual',
    });
  });
  it('removes only the departing participant, and allows only the owner to delete the group', async () => {
    await publish();
    await join();
    await publish();
    await pg.query('select public.piano_challenge_leave($1)', [challenge]);
    expect(await snapshot()).toEqual([]);
    await as(alice);
    expect((await snapshot())[0].participants).toHaveLength(1);
    expect((await snapshot())[0].entries).toHaveLength(1);
    await pg.query('select public.piano_challenge_leave($1)', [challenge]);
    expect(await snapshot()).toEqual([]);
  });
});
