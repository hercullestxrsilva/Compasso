import { expect, test, type Page } from '@playwright/test';
import { countRows, mainHeading, mainNav } from './helpers';

/** A MIDI piano made of JavaScript: window.piano.press(midi) sends what a real one would. */
async function plugPiano(page: Page, answer: 'ready' | 'denied' | 'empty' = 'ready') {
  await page.addInitScript(answer => {
    type Input = { name: string; state: string; onmidimessage: ((e: unknown) => void) | null };
    const input: Input = { name: 'Piano de teste', state: 'connected', onmidimessage: null };
    const access = {
      inputs: new Map(answer === 'empty' ? [] : [['1', input]]),
      onstatechange: null as (() => void) | null,
    };
    Object.assign(window, {
      piano: {
        press: (midi: number) => {
          const send = (data: number[]) =>
            input.onmidimessage?.({ data: new Uint8Array(data), timeStamp: performance.now() });
          send([0x90, midi, 80]);
          send([0x80, midi, 0]);
        },
        plug: () => {
          access.inputs.set('1', input);
          access.onstatechange?.();
        },
      },
    });
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => {
        if (answer === 'denied') throw new DOMException('no', 'NotAllowedError');
        return access;
      },
    });
  }, answer);
}
const press = (page: Page, midi: number) =>
  page.evaluate(
    midi => (window as unknown as { piano: { press: (n: number) => void } }).piano.press(midi),
    midi,
  );

const stage = (page: Page) => page.getByRole('region', { name: 'Partitura', exact: true });
async function openReading(page: Page) {
  await page.goto('/#/leitura');
  await expect(mainHeading(page)).toHaveText('Leitura à primeira vista');
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-notehead').first()).toBeVisible();
}
/** The notes of the exercise on screen, rebuilt from its seed: [tick, midi], in order. */
async function expected(page: Page, level: number): Promise<{ tick: number; midi: number }[]> {
  const seed = Number(await stage(page).getAttribute('data-seed'));
  return page.evaluate(
    async ({ seed, level }) => {
      const path = '/src/sightreading/generator.ts';
      const { generateExercise, targetsOf } = await import(/* @vite-ignore */ path);
      return targetsOf(generateExercise({ level, hands: 'auto', key: 'auto', meter: 'auto', bars: 0 }, seed));
    },
    { seed, level },
  );
}

test('the score waits for the right keys of a MIDI piano and keeps the result', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await plugPiano(page);
  await page.goto('/');
  await mainNav(page).getByRole('button', { name: 'Leitura' }).click();
  await openReading(page);
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await expect(page.getByText('Piano de teste')).toBeVisible();
  await press(page, 60);
  await expect(page.getByText('Última tecla: Dó 4.')).toBeVisible();

  await page.locator('.reading-level select').selectOption('4');
  await expect(page.locator('.reading-paper[data-drawn="true"]')).toBeVisible();
  const notes = await expected(page, 4);
  const start = stage(page).getByRole('button', { name: 'Começar' });
  await start.click();
  await expect(page.locator('.reading-level select')).toBeDisabled();
  // A wrong key does not move the score; its note is then marked as corrected.
  await press(page, 61);
  await expect(page.getByText('Você tocou Dó♯. Olhe a nota de novo.')).toBeVisible();
  for (const { midi } of notes) await press(page, midi);

  const first = notes.filter(n => n.tick === notes[0].tick).length;
  const score = Math.round((100 * (notes.length - first)) / notes.length);
  await expect(page.locator('.reading-outcome')).toContainText(`${score}%`);
  await expect(page.locator('.reading-outcome')).toContainText('1 tecla errada');
  await expect(page.locator('.vf-notehead[data-status="fixed"]')).toHaveCount(first);
  await expect(page.locator('.vf-notehead[data-status="right"]')).toHaveCount(notes.length - first);
  await page.getByLabel('Nomes das notas').check();
  await expect(page.locator('.note-name')).toHaveCount(notes.length);

  // The same sitting is one session in the history, whatever the number of exercises.
  await stage(page).getByRole('button', { name: 'Repetir' }).click();
  await expect(page.getByText('2ª vez neste exercício.')).toBeVisible();
  await start.click();
  for (const { midi } of notes) await press(page, midi);
  await expect(page.locator('.reading-outcome')).toContainText('100%');
  await expect(page.locator('.reading-history li')).toHaveCount(2);
  expect(await countRows(page)).toMatchObject({ readings: 2, sessions: 1 });
  await page.goto('/#/evolucao/historico');
  const row = page.locator('.history-row').filter({ hasText: 'Leitura à primeira vista' });
  await expect(row).toContainText('Nível 4 · 2 exercícios');
  expect(errors).toEqual([]);
});

test('with the metronome, notes on the beat are right and the ones left out are missed', async ({ page }) => {
  await plugPiano(page);
  await openReading(page);
  await page.getByRole('button', { name: 'Com metrônomo' }).click();
  await page.getByText('Personalizar exercício').click();
  const bpm = page.getByLabel(/^Andamento/);
  await bpm.fill('150');
  await bpm.blur();
  const notes = await expected(page, 1);
  // Level 1 is always 4/4 in C, one hand: play the first two bars as the cursor reaches each note.
  const played = notes.filter(n => n.tick < 32);
  await page.evaluate(
    ({ played }) => {
      const piano = (window as unknown as { piano: { press: (n: number) => void } }).piano;
      const beat = 60_000 / 150;
      const watch = new MutationObserver(() => {
        // The cursor appears on the first beat; the following notes are timed from it.
        if (!document.querySelector('.reading-cursor')) return;
        watch.disconnect();
        for (const { tick, midi } of played) setTimeout(() => piano.press(midi), (tick / 4) * beat);
      });
      watch.observe(document.querySelector('.reading-paper')!, { childList: true, subtree: true });
    },
    { played },
  );
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('.reading-count')).toBeVisible();
  const outcome = page.locator('.reading-outcome');
  await expect(outcome).toBeVisible({ timeout: 20_000 });
  await expect(outcome).toContainText(
    notes.length - played.length === 1 ? '1 não tocada' : `${notes.length - played.length} não tocadas`,
  );
  await expect(page.locator('.vf-notehead[data-status="missed"]')).toHaveCount(notes.length - played.length);
  await expect(outcome).not.toContainText('tecla errada');
  await expect(page.locator('.reading-history li')).toContainText('150 BPM');
});

test('without MIDI: the on-screen keyboard checks the notes, or the student does', async ({ page }) => {
  await page.addInitScript(() => {
    // As in Safari.
    Reflect.deleteProperty(Navigator.prototype, 'requestMIDIAccess');
  });
  await openReading(page);
  await expect(page.getByRole('button', { name: 'Eu mesmo avalio' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Piano MIDI' }).click();
  await expect(page.getByText('Este navegador não lê MIDI.')).toBeVisible();

  await page.getByRole('button', { name: 'Teclado na tela' }).click();
  const notes = await expected(page, 1);
  const keys = page.getByRole('group', { name: 'Teclado na tela' }).last();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await stage(page).getByRole('button', { name: 'Dica' }).click();
  await expect(keys.locator('.hint')).toHaveCount(1);
  for (const { midi } of notes) await keys.locator(`[data-midi="${midi}"]`).click();
  await expect(page.locator('.reading-outcome')).toContainText('1 corrigida');

  await page.getByRole('button', { name: 'Eu mesmo avalio' }).click();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await stage(page).getByRole('button', { name: 'Terminei' }).click();
  await page.getByRole('group', { name: 'Como foi a leitura?' }).getByRole('button').last().click();
  await expect(page.getByText('Avaliação guardada.')).toBeVisible();
  expect(await countRows(page)).toMatchObject({ readings: 2, sessions: 1 });
});

test('a refused permission and a piano plugged in later are explained', async ({ page, context }) => {
  await plugPiano(page, 'denied');
  await openReading(page);
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await expect(page.getByText('O acesso ao MIDI está bloqueado.')).toBeVisible();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByText('Nenhum piano conectado.')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

  const other = await context.newPage();
  await plugPiano(other, 'empty');
  await openReading(other);
  await other.getByRole('button', { name: 'Conectar piano' }).click();
  await expect(other.getByText('Nenhum piano encontrado.')).toBeVisible();
  await other.evaluate(() => (window as unknown as { piano: { plug: () => void } }).piano.plug());
  await expect(other.getByText('Piano de teste')).toBeVisible();
});

test('the reading page fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReading(page);
  for (const level of ['1', '6', '10']) {
    await page.locator('.reading-level select').selectOption(level);
    await expect(page.locator('.reading-paper[data-drawn="true"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});
