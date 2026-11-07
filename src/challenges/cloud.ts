import { cloud } from '../services';
import { sharedChallengesSchema, type Challenge, type SharedChallenge, type StudyEntry } from './model';

export async function challengeRpc(name: string, args?: Record<string, unknown>) {
  if (!cloud) throw new Error('A conexão online dos desafios ainda não foi ativada.');
  const { data, error } = await cloud.rpc(name, args);
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42P01')
      throw new Error('Os desafios online ainda não estão disponíveis nesta instalação.');
    throw new Error(error.message || 'Não foi possível conectar. Tente novamente.');
  }
  return data;
}
export async function loadChallenges(): Promise<SharedChallenge[]> {
  const result = sharedChallengesSchema.safeParse(await challengeRpc('piano_challenge_snapshot'));
  if (!result.success)
    throw new Error('Não foi possível ler os desafios. Atualize a página e tente novamente.');
  return result.data;
}
export function createSharedChallenge(challenge: Challenge, name: string) {
  return challengeRpc('piano_challenge_create', { p_rules: challenge, p_name: name });
}
/** Only dates and active seconds leave this device. Notes, score titles and media stay local. */
export async function publishSessions(challengeId: string, entries: StudyEntry[]) {
  for (let start = 0; start < entries.length; start += 5000) {
    await challengeRpc('piano_challenge_publish', {
      p_challenge: challengeId,
      p_entries: entries.slice(start, start + 5000).map(e => ({ id: e.id, day: e.day, seconds: e.seconds })),
    });
  }
}
