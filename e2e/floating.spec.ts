import { test, expect } from '@playwright/test';
import { addPiece, fixture, mainNav, expectPainted, scorePage } from './helpers';

test('floating pulse follows navigation and fullscreen and yields to practice', async ({ page }) => {
  await addPiece(page, 'Prelúdio', 'partitura-teste.pdf');
  await expectPainted(scorePage(page, 'partitura-teste'));
  await page.getByRole('button', { name: 'Tela cheia', exact: true }).click();
  const metro = page.getByRole('group', { name: 'Metrônomo flutuante' });
  await metro.getByLabel('Ajustar metrônomo flutuante').click();
  await metro.getByLabel('BPM do metrônomo flutuante').fill('120');
  await metro.getByLabel('Pulsos por compasso').selectOption('3');
  await metro.getByLabel('Iniciar metrônomo flutuante').click();
  await expect(metro.locator('i.lit')).toHaveCount(1);
  await expect(metro.locator('.fm-count span:nth-child(2) i.lit')).toHaveCount(1);
  await metro.getByLabel('Recolher metrônomo').click();
  await page.getByRole('button', { name: 'Sair da tela cheia' }).click();
  await mainNav(page).getByRole('button', { name: 'Praticar', exact: true }).click();
  await expect(metro.getByLabel('Parar metrônomo flutuante')).toBeVisible();
  await expect(metro).toContainText('120');
  await page.getByRole('button', { name: 'Iniciar prática', exact: true }).click();
  await expect(metro).toBeHidden();
  await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
  await expect(metro.getByLabel('Iniciar metrônomo flutuante')).toBeVisible();
});

test('audio practice loops the marked interval at reduced speed', async ({ page }) => {
  await page.goto('/#/evolucao/gravacoes');
  await page.locator('.import-attempt input').setInputFiles(fixture('audio-teste.wav'));
  const row = page.locator('.recording-row').first();
  const audio = row.locator('audio');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.duration)).toBeGreaterThan(1);
  await row.getByLabel('Velocidade do áudio').selectOption('0.75');
  await row.getByText('Marcar A').click();
  await row.getByText('Marcar B').click();
  await expect(row.getByRole('status')).toContainText('meio segundo');
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 0.8;
  });
  await row.getByText('Marcar B').click();
  await expect(row.getByText('Repetir A–B')).toHaveAttribute('aria-pressed', 'true');
  await audio.evaluate((el: HTMLAudioElement) => el.play());
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0.35);
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeLessThan(0.3);
  await row.getByText('Limpar').click();
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(1);
});
test('counts four triplets with an offline voice and can switch to clicks', async ({ page }) => {
  await page.goto('/#/hoje');
  const metro = page.getByRole('group', { name: 'Metrônomo flutuante' });
  await metro.getByLabel('Ajustar metrônomo flutuante').click();
  await expect(metro.locator('.fm-count')).toHaveAccessibleName('1 e e 2 e e 3 e e 4 e e');
  await expect(metro.getByLabel('Som da contagem')).toHaveValue('voice');
  await metro.getByLabel('Iniciar metrônomo flutuante').click();
  // Each count is lit for 250 ms of a 3 s bar: looking once a second, the default, can miss it every time.
  const lit = () => metro.locator('.fm-count span:nth-child(2) i.lit').allTextContents();
  await expect.poll(lit, { intervals: [40] }).toEqual(['2']);
  await expect.poll(lit, { intervals: [40] }).toEqual(['e']);
  await metro.getByLabel('Som da contagem').selectOption('click');
  await metro.getByLabel('Divisão do tempo').selectOption('1');
  await expect(metro.locator('.fm-count')).toHaveAccessibleName('1 2 3 4');
  await expect(metro.getByLabel('Parar metrônomo flutuante')).toBeVisible();
});
