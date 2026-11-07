import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { db } from '../src/db';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { backupTables, makeBackupZip, openBackup } from '../src/backup';
const clear = async () => {
  for (const table of backupTables) await db.table(table).clear();
};
afterEach(clear);
it('carries personal goals and manual check-ins through a portable ZIP, without copying online groups', async () => {
  await db.challenges.add({
    id: 'challenge',
    title: 'Constância',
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
  });
  await db.challengeCheckins.add({
    id: 'checkin',
    challengeId: 'challenge',
    day: '2026-10-01',
    seconds: 600,
    note: 'Mãos separadas',
    createdAt: '2026-10-01',
  });
  const { blob } = await makeBackupZip();
  await clear();
  const opened = await openBackup(blob);
  await opened.apply();
  expect((await db.challenges.get('challenge'))?.target).toBe(5);
  expect((await db.challengeCheckins.get('checkin'))?.note).toBe('Mãos separadas');
});
it('rejects orphan study entries before replacing any data and accepts backups from before challenges', async () => {
  const { blob } = await makeBackupZip();
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
  delete manifest.tables.challenges;
  delete manifest.tables.challengeCheckins;
  files['manifest.json'] = strToU8(JSON.stringify(manifest));
  await (await openBackup(new Blob([zipSync(files)]))).apply();
  expect(await db.challenges.count()).toBe(0);
  manifest.tables.challengeCheckins = [
    {
      id: 'orphan',
      challengeId: 'missing',
      day: '2026-10-01',
      seconds: 600,
      note: 'Escalas',
      createdAt: '2026-10-01',
    },
  ];
  files['manifest.json'] = strToU8(JSON.stringify(manifest));
  await expect(openBackup(new Blob([zipSync(files)]))).rejects.toThrow(/desafio|referências/);
});
