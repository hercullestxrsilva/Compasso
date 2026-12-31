import { expect, test } from '@playwright/test';
import { addPiece, mainHeading } from './helpers';

test('who arrives for the first time sees where to begin, until there is something of their own', async ({
  page,
}) => {
  const welcome = page.getByRole('region', { name: 'Comece por aqui' });
  for (const [button, heading] of [
    [/Aprender acordes/, 'Harmonia e jazz'],
    [/Ler uma partitura/, 'Leitura à primeira vista'],
    [/Tocar uma escala/, 'Aquecimento'],
  ] as const) {
    await page.goto('/#/hoje');
    await welcome.getByRole('button', { name: button }).click();
    await expect(mainHeading(page)).toHaveText(heading);
  }
  await page.goto('/#/hoje');
  await welcome.getByRole('button', { name: /Abrir sua partitura/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/#/repertorio');
  await addPiece(page, 'Minha primeira peça');
  await page.goto('/#/hoje');
  await expect(mainHeading(page)).toHaveText('Hoje, ao piano.');
  await expect(page.getByText('1 no seu repertório')).toBeVisible();
  await expect(welcome).toBeHidden();
});

test('Preferências gives the information that helps to report a problem', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('blocked')) },
    });
  });
  await page.goto('/#/preferencias');
  await page.getByRole('button', { name: 'Copiar informações' }).click();
  await expect(page.getByText(/^Compasso \d+\.\d+\.\d+ · .*tela \d+×\d+/)).toBeVisible();
});
