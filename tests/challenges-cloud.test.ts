import { beforeEach, expect, it, vi } from 'vitest';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/services', () => ({ cloud: { rpc } }));
import { loadChallenges, publishSessions } from '../src/challenges/cloud';
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
});
it('publishes only date, seconds and identity, without sending private annotations', async () => {
  await publishSessions('group', [
    {
      id: 's',
      participantId: 'me',
      day: '2026-10-01',
      seconds: 600,
      source: 'session',
      note: 'Observação privada do professor',
    },
  ]);
  expect(rpc).toHaveBeenCalledWith('piano_challenge_publish', {
    p_challenge: 'group',
    p_entries: [{ id: 's', day: '2026-10-01', seconds: 600 }],
  });
});
it('splits large histories into retryable idempotent batches', async () => {
  await publishSessions(
    'group',
    Array.from({ length: 5001 }, (_, i) => ({
      id: String(i),
      participantId: 'me',
      day: '2026-10-01',
      seconds: 60,
      source: 'session' as const,
      note: '',
    })),
  );
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc.mock.calls[0][1].p_entries).toHaveLength(5000);
  expect(rpc.mock.calls[1][1].p_entries).toHaveLength(1);
});
it('explains an unconfigured database and rejects malformed responses instead of drawing fake data', async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } });
  await expect(loadChallenges()).rejects.toThrow('ainda não estão disponíveis');
  rpc.mockResolvedValueOnce({ data: [{ title: 'invalid' }], error: null });
  await expect(loadChallenges()).rejects.toThrow('Não foi possível ler');
  rpc.mockResolvedValueOnce({ data: [], error: null });
  expect(await loadChallenges()).toEqual([]);
});
