import { expect, test } from '@playwright/test';
import { mainHeading, mainNav } from './helpers';

// Chrome's built-in fake camera and microphone: the whole flow runs without real devices.
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['camera', 'microphone'],
});

test('records a video of the practice and keeps it in the app', async ({ page }) => {
  await page.goto('/#/praticar');
  await expect(mainHeading(page)).toHaveText('Hora de praticar');
  // Dragged a little, the floating metronome is still in the corner where the recording panel opens.
  const metro = page.getByRole('group', { name: 'Metrônomo flutuante' });
  const corner = (await metro.boundingBox())!;
  const grip = (await metro.getByLabel('Ajustar metrônomo flutuante').boundingBox())!;
  await page.mouse.move(grip.x + 20, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x - 10, grip.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await metro.boundingBox())!.y).toBeLessThan(grip.y - 10);
  await page.getByRole('button', { name: 'Gravar vídeo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Gravar vídeo' });
  // The preview shows the camera, and the cameras on the system are listed.
  await expect
    .poll(() => dialog.getByLabel('Imagem da câmera').evaluate((v: HTMLVideoElement) => v.videoWidth))
    .toBeGreaterThan(0);
  await expect(dialog.getByLabel('Câmera').locator('option')).not.toHaveCount(0);

  // A browser that can write into folders offers one; this test keeps the video in the app.
  const inApp = dialog.getByRole('radio', { name: /Neste app/ });
  if (await inApp.count()) await inApp.check();
  await dialog.getByRole('button', { name: 'Gravar', exact: true }).click();
  // Recording, the dialog gives way to a small panel: the rest of the screen stays usable.
  await expect(dialog).toBeHidden();
  const panel = page.getByRole('region', { name: 'Gravação de vídeo' });
  await expect(panel.getByRole('timer')).toBeVisible();
  // The floating metronome sits right above the panel, also when the panel shrinks or the metronome opens.
  const gap = async () => {
    const [above, below] = [(await metro.boundingBox())!, (await panel.boundingBox())!];
    return Math.round(below.y - above.y - above.height);
  };
  await expect.poll(gap).toBe(12);
  await metro.getByLabel('Ajustar metrônomo flutuante').click();
  await expect(metro.getByLabel('Volume flutuante')).toBeVisible();
  await expect.poll(gap).toBe(12);
  await metro.getByLabel('Recolher metrônomo').click();
  // The metronome controls stay usable under the panel (no dialog blocks them).
  await page.getByRole('button', { name: 'Toque o pulso' }).click();
  await expect(page.getByRole('button', { name: 'Toque de novo' })).toBeVisible();
  await page.waitForTimeout(2500);
  await panel.getByRole('button', { name: 'Esconder a imagem da câmera' }).click();
  await expect(panel.getByLabel('Imagem da câmera', { exact: true })).toHaveCount(0);
  await expect.poll(gap).toBe(12);
  await panel.getByRole('button', { name: 'Parar' }).click();
  await expect(dialog.getByText(/foi guardado no app/)).toBeVisible();
  // Without the panel, the metronome is back in the corner.
  await expect.poll(async () => Math.round((await metro.boundingBox())!.y)).toBe(Math.round(corner.y));
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).last().click();

  await mainNav(page).getByRole('button', { name: 'Evolução' }).click();
  await page.getByRole('tab', { name: 'Minhas gravações' }).click();
  const video = page.locator('video.recording-video');
  await expect(video).toHaveCount(1);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
});
