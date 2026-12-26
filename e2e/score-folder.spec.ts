import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { expectPainted, fixture, mainHeading, scorePage } from './helpers';

/** The system's folder dialog cannot be driven: a real folder of the browser's private storage stands in. */
async function useFolder(page: Page) {
  await page.addInitScript(() => {
    const pick = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Partituras');
    Object.assign(window, { showDirectoryPicker: pick });
  });
}
const score = [...readFileSync(fixture('partitura-teste.pdf'))];
const text = (value: string) => [...Buffer.from(value)];

const write = (page: Page, files: Record<string, number[]>) =>
  page.evaluate(async files => {
    const root = await navigator.storage.getDirectory();
    for (const [path, bytes] of Object.entries(files)) {
      const parts = path.split('/');
      const name = parts.pop()!;
      let dir = await root.getDirectoryHandle('Partituras', { create: true });
      for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
      const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await out.write(new Uint8Array(bytes));
      await out.close();
    }
  }, files);

test('a folder of scores becomes pieces, and later only the new ones are offered', async ({ page }) => {
  await useFolder(page);
  await page.goto('/#/repertorio');
  await expect(mainHeading(page)).toHaveText('Repertório');
  await write(page, {
    'Bach - Invenção 1.pdf': score,
    'Bach - Invenção 1 (1).pdf': score,
    'Chopin/Estudos/Op. 10 nº 3.pdf': [...score, 10],
    'quebrado.pdf': text('isto não é um PDF'),
    'leia-me.txt': text('nada'),
  });
  await page.getByRole('button', { name: 'Importar pasta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Partituras de “Partituras”' });
  const files = dialog.getByRole('region', { name: 'Novas' }).getByRole('listitem');
  await expect(files).toHaveCount(3);
  await expect(dialog.getByText('1 cópia repetida foi pulada.')).toBeVisible();
  await expect(dialog.getByLabel('Compositor de Op. 10 nº 3.pdf')).toHaveValue('Chopin');
  await dialog.getByLabel('Nome da peça de Op. 10 nº 3.pdf').fill('Tristesse');
  await dialog.getByRole('button', { name: 'Importar 3 peças' }).click();
  // The broken file is reported; the others are in.
  await expect(dialog.getByRole('listitem')).toHaveText(/quebrado\.pdf.*Não é um PDF válido/);
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  const cards = page.locator('.piece-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: 'Tristesse' })).toContainText('Chopin');

  // After a restart the folder is remembered. The broken file is refused for good.
  await page.reload();
  const search = page.getByRole('button', { name: 'Buscar novas' });
  await search.click();
  await expect(files).toHaveCount(1);
  await dialog.getByLabel('Importar quebrado.pdf').uncheck();
  await dialog.getByRole('button', { name: 'Deixar de fora' }).click();
  await expect(dialog).toBeHidden();

  await write(page, { 'Satie - Gymnopédie nº 1.pdf': [...score, 10, 10] });
  await search.click();
  await expect(files).toHaveCount(1);
  await expect(dialog.getByRole('region', { name: 'Deixadas de fora antes' })).toContainText('quebrado.pdf');
  await expect(dialog.getByLabel('Importar quebrado.pdf')).not.toBeChecked();
  await dialog.getByLabel('Entram no repertório como').selectOption('studying');
  await dialog.getByRole('button', { name: 'Importar 1 peça' }).click();
  await expect(page.getByText('1 peça no repertório.')).toBeVisible();
  await cards.first().getByRole('button', { name: 'Gymnopédie nº 1', exact: true }).click();
  await expect(mainHeading(page)).toHaveText('Gymnopédie nº 1');
  await expectPainted(scorePage(page, 'Satie - Gymnopédie nº 1'));

  // The folder is gone (or the Drive is closed): said plainly, with a way out.
  await page.evaluate(async () =>
    (await navigator.storage.getDirectory()).removeEntry('Partituras', { recursive: true }),
  );
  await page.goto('/#/repertorio');
  await search.click();
  await expect(dialog.getByRole('alert')).toContainText('não foi encontrada');
  await write(page, { 'Bach - Invenção 1.pdf': score });
  await dialog.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(dialog.getByText('Nada novo')).toBeVisible();
});

test('without folder access, several PDFs are picked at once; the list fits a phone', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { showDirectoryPicker: undefined }));
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/#/repertorio');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar PDFs' }).click();
  await (await chooser).setFiles([fixture('partitura-teste.pdf'), fixture('partitura-jpeg2000.pdf')]);
  const dialog = page.getByRole('dialog', { name: 'Importar partituras' });
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  const overflow = await dialog.evaluate(el => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: 'Importar 2 peças' }).click();
  await expect(page.locator('.piece-card')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Buscar novas' })).toHaveCount(0);
});
