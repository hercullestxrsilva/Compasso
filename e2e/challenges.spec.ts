import { expect, test, type Page } from '@playwright/test';

async function create(page: Page, minutes = false) {
  await page.goto('/#/evolucao/desafios');
  await expect(page.getByRole('tab', { name: 'Desafios' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Criar desafio', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Criar desafio de estudo' });
  await expect(form.getByLabel('Competir com participantes em outros aparelhos')).toBeDisabled();
  if (minutes) await form.getByLabel('Como medir').selectOption('minutes');
  await form.getByRole('button', { name: 'Criar desafio', exact: true }).click();
  await expect(form).toBeHidden();
}
async function log(page: Page, minutes: number, note: string) {
  await page.getByRole('button', { name: 'Registrar estudo fora do app' }).click();
  const form = page.getByRole('dialog', { name: 'Registrar estudo fora do app' });
  await form.getByLabel('Minutos de prática ativa').fill(String(minutes));
  await form.getByLabel('O que você estudou?').fill(note);
  await form.getByRole('button', { name: 'Salvar estudo' }).click();
  await expect(form).toBeHidden();
}
test('personal goals count each day once, persist, withdraw and archive on desktop and tablet', async ({
  page,
}) => {
  await create(page);
  const progress = page.getByRole('progressbar', { name: 'Progresso do desafio' });
  await expect(progress).toHaveAttribute('value', '0');
  await log(page, 5, 'Escala de Dó');
  await expect(progress).toHaveAttribute('value', '0');
  await log(page, 5, 'Compasso 8, mão esquerda');
  await expect(progress).toHaveAttribute('value', '1');
  await log(page, 15, 'Leitura à primeira vista');
  await expect(progress).toHaveAttribute('value', '1');
  await page.reload();
  await expect(progress).toHaveAttribute('value', '1');
  await expect(page.getByText('Leitura à primeira vista', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('desafios.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page
    .locator('.challenge-feed article')
    .filter({ hasText: 'Leitura à primeira vista' })
    .getByRole('button', { name: 'Retirar' })
    .click();
  await page
    .getByRole('dialog', { name: 'Retirar este registro?' })
    .getByRole('button', { name: 'Retirar', exact: true })
    .click();
  await expect(page.getByText('Leitura à primeira vista', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Arquivar', exact: true }).click();
  await expect(progress).toBeHidden();
  await page.getByLabel('Mostrar pessoais arquivados').check();
  await expect(progress).toHaveAttribute('value', '1');
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await page.getByLabel('Mostrar pessoais arquivados').uncheck();
  await expect(progress).toHaveAttribute('value', '1');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
test('existing practice sessions count automatically and minutes obey the daily cap', async ({ page }) => {
  await create(page, true);
  await page.evaluate(async () => {
    const dbPath = '/src/db.ts',
      domainPath = '/src/domain.ts';
    const { db } = await import(/* @vite-ignore */ dbPath);
    const { defaultConfig } = await import(/* @vite-ignore */ domainPath);
    await db.sessions.add({
      id: crypto.randomUUID(),
      title: 'Escala',
      hand: 'both',
      config: defaultConfig,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      activeSeconds: 1200,
      completedRepetitions: 1,
      note: '',
      completed: true,
    });
  });
  const progress = page.getByRole('progressbar', { name: 'Progresso do desafio' });
  await expect(progress).toHaveAttribute('value', '20');
  await log(page, 60, 'Estudo no piano acústico');
  await expect(progress).toHaveAttribute('value', '45');
  await page.getByRole('button', { name: 'Praticar agora' }).click();
  await expect(page).toHaveURL(/#\/praticar$/);
});
