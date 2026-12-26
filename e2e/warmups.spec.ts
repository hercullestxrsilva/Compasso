import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { countRows, drag, expectPainted, fixture, mainHeading, mainNav, scoreOverlay } from './helpers';
import { plugPiano, press } from './piano';

/** A one-page scale book with printed titles, like the books the app splits by their text. */
async function scaleBook() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  const titles = ['C Major', 'G Major', 'A minor', 'A harmonic minor'];
  titles.forEach((title, i) => {
    const top = 90 + i * 180;
    page.drawText(title, { x: 60, y: 842 - top, size: 12, font });
    // A grand staff under each title, so every crop has ink.
    for (const staff of [30, 90])
      for (let line = 0; line < 5; line++)
        page.drawLine({
          start: { x: 60, y: 842 - (top + staff + line * 8) },
          end: { x: 535, y: 842 - (top + staff + line * 8) },
          thickness: 1,
          color: rgb(0, 0, 0),
        });
  });
  return Buffer.from(await pdf.save());
}

async function openImport(page: Page) {
  await page.goto('/#/aquecimento');
  await expect(mainHeading(page)).toHaveText('Aquecimento');
  await page.getByRole('button', { name: 'Importar PDF' }).first().click();
  return page.getByRole('dialog', { name: 'Importar para o aquecimento' });
}

test('a scale book is split by its titles, and a scale goes straight to practice', async ({ page }) => {
  const dialog = await openImport(page);
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'escalas.pdf', mimeType: 'application/pdf', buffer: await scaleBook() });
  await expect(dialog.getByText('Encontramos 4 escalas pelos títulos do PDF.')).toBeVisible();
  await dialog.getByLabel('Nome da coleção').fill('Minhas escalas');
  await dialog.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('tab', { name: /Minhas escalas/ })).toHaveAttribute('aria-selected', 'true');
  // Major and minor forms share the collection: a switch chooses the form, chips choose the key.
  await page.getByRole('button', { name: 'Menor harmônica' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Lá menor harmônica');
  await page.getByRole('button', { name: 'Maior', exact: true }).click();
  await page.getByRole('button', { name: /^Sol maior/ }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Sol maior');
  await expectPainted(page.getByRole('img', { name: 'Partitura: Sol maior' }));

  await page.getByRole('button', { name: 'Praticar Sol maior' }).click();
  await expect(page).toHaveURL(/#\/praticar\//);
  const target = page.getByLabel('O que vamos estudar?');
  await expect(target.locator('option:checked')).toHaveText('Sol maior');
  await expect(target.locator('optgroup', { has: page.locator('option:checked') })).toHaveAttribute(
    'label',
    'Aquecimento · Minhas escalas',
  );

  // Warm-ups stay out of the repertoire and open the day's plan.
  await mainNav(page).getByRole('button', { name: 'Repertório' }).click();
  await expect(page.getByText('Minhas escalas')).toHaveCount(0);
  await mainNav(page).getByRole('button', { name: 'Hoje' }).click();
  await expect(page.getByText('aquecimento do dia')).toBeVisible();
});

test('a book of études is split by page, then refined by hand', async ({ page }) => {
  const dialog = await openImport(page);
  await dialog.locator('input[type=file]').setInputFiles(fixture('partitura-teste.pdf'));
  await expect(dialog.getByText(/Não reconhecemos a divisão deste arquivo \(2 páginas\)/)).toBeVisible();
  await expect(dialog.getByLabel('Tipo')).toHaveValue('etudes');
  await dialog.getByLabel('Nome da coleção').fill('Czerny op. 599');
  await dialog.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByRole('button', { name: 'Nº 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nº 2', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Nº 2');

  await page.getByRole('button', { name: 'Organizar exercícios' }).click();
  await expect(page.getByRole('heading', { name: 'Organizar exercícios' })).toBeVisible();
  // The editor opens with the marking tool: one drag makes the next exercise.
  await drag(page, scoreOverlay(page), [0.1, 0.2], [0.9, 0.35]);
  await expect(page.getByText('Nº 3 marcado.')).toBeVisible();
  const name = page.getByLabel('Nome do exercício 3');
  await name.fill('Estudo em Dó');
  await name.press('Enter');
  await page.getByRole('button', { name: 'Subir Estudo em Dó' }).click();
  await expect(page.getByLabel('Nome do exercício 2')).toHaveValue('Estudo em Dó');
  await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.locator('.exercise-chips .key-chip strong')).toHaveText(['Nº 1', 'Estudo em Dó', 'Nº 2']);

  await page.getByRole('button', { name: 'Excluir coleção' }).click();
  const confirm = page.getByRole('dialog', { name: 'Excluir coleção?' });
  await confirm.getByRole('button', { name: 'Excluir coleção' }).click();
  await expect(page.getByText('Seu aquecimento começa aqui')).toBeVisible();
});

/** Written for this test. */
const technique = {
  format: 'compasso-leitura',
  version: 1,
  title: 'Técnica de teste',
  use: 'warmup',
  pieces: [
    {
      number: '1',
      title: 'Presto',
      meter: '2/2',
      tempo: { text: 'Presto', figure: 'h', bpm: 100 },
      right: '&b4 c5q d5 @8 c5h | @0 c5t d5t e5t f5t g5e.. a5t g5q f5q.',
      left: 'R | c3w',
    },
    { number: '2', title: 'Allegro', meter: '2/4', right: 'e4h*', left: 'c3h' },
  ],
};

test('a technique book is a tab of the warm-ups, and the piano checks its studies', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await plugPiano(page);
  await page.goto('/#/aquecimento');
  const add = (content: object) =>
    page.getByLabel('Arquivo do livro').setInputFiles({
      name: 'livro.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(content)),
    });
  // A reading book is kept too, in its own place.
  await add({ ...technique, title: 'Caderno', use: undefined });
  await expect(page.getByText('“Caderno” é um livro de leitura e está em Leitura.')).toBeVisible();
  await add(technique);
  await expect(page.getByRole('tab', { name: /Técnica de teste/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: '1 · Presto' })).toBeVisible();
  await expect(page.getByText('Estudo nº 1: ainda não tocado')).toBeVisible();
  // Eleven notes, the rest and the whole note of the left hand, and the small grace note.
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-notehead')).toHaveCount(14);

  const score = page.getByRole('region', { name: 'Partitura', exact: true });
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await score.getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('fieldset.reading-setup[disabled]')).toBeVisible();
  // With its grace note, the octave line and both hands at the start of the second bar.
  for (const midi of [71, 72, 74, 84, 72, 48, 74, 76, 77, 79, 81, 79, 77]) await press(page, midi);
  await expect(page.locator('.reading-outcome')).toContainText('100%');
  await expect(page.locator('.reading-outcome')).toContainText('na 1ª vez');
  await expect(page.getByText(/Estudo nº 1: 1 vez · última hoje · melhor 100%/)).toBeVisible();

  // The same study again at once, or the next one.
  await expect(async () => {
    // For a moment after the end the button does nothing, so that a late tap does not lose the result.
    await score.getByRole('button', { name: 'Repetir' }).click({ timeout: 1000 });
    await expect(page.locator('fieldset.reading-setup[disabled]')).toBeVisible({ timeout: 300 });
  }).toPass();
  await score.getByRole('button', { name: 'Parar' }).click();
  await page.getByRole('button', { name: /^Estudo nº 2, Allegro/ }).click();
  await expect(page).toHaveURL(/#\/aquecimento\/[^/]+\/2$/);
  await expect(page.getByRole('heading', { name: '2 · Allegro' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '2 · Allegro' })).toBeVisible();

  // A slow half note is counted in quarters.
  await page.getByRole('button', { name: /^Estudo nº 1, Presto, melhor 100%/ }).click();
  await page.getByRole('button', { name: 'Com metrônomo' }).click();
  await page.getByLabel('Andamento').selectOption('40');
  await expect(page.getByText('Presto, mínima = 100 · aqui ♩ = 80')).toBeVisible();

  // Reading does not count it, and does not list the book.
  await mainNav(page).getByRole('button', { name: 'Leitura' }).click();
  await expect(page.locator('.reading-paper[data-drawn="true"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Suas leituras' })).toHaveCount(0);
  await page.getByRole('button', { name: 'De um livro' }).click();
  // Only the list of pieces: there is no other book to choose.
  await expect(page.locator('.reading-book select')).toHaveCount(1);

  await mainNav(page).getByRole('button', { name: 'Aquecimento' }).click();
  await page.getByRole('button', { name: 'Excluir livro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click();
  await expect(page.getByText('Seu aquecimento começa aqui')).toBeVisible();
  expect(await countRows(page)).toMatchObject({ readings: 1, readingBooks: 1 });
  expect(errors).toEqual([]);
});

test('without a metronome number in the book, each study keeps the tempo of the student', async ({
  page,
}) => {
  await plugPiano(page);
  await page.goto('/#/aquecimento');
  await page.getByLabel('Arquivo do livro').setInputFiles({
    name: 'livro.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        ...technique,
        pieces: [
          {
            number: '1',
            title: 'Vivace',
            meter: '6/8',
            tempo: { figure: 'q.' },
            right: 'c5s6 d5s6 e5s6 f5s6 e5s6 d5s6 c5t5 d5t5 e5t5 d5t5 c5t5 d5ev e5e e5e',
            left: 'c3q. c3q.',
          },
          // A dotted rest, and a sign in the middle of a bar where the upper part is silent.
          { number: '2', title: 'Allegro', meter: '4/4', right: 're. e5s c5q {dim.} xh // c4w', left: 'c3w' },
        ],
      }),
    ),
  });
  await expect(page.getByRole('heading', { name: '1 · Vivace' })).toBeVisible();
  // One number for the six notes and one for the five.
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-tuplet')).toHaveCount(2);
  await page.getByRole('button', { name: 'Com metrônomo' }).click();
  const tempo = page.getByLabel(/^Andamento/);
  await expect(tempo).toHaveValue('80');
  await tempo.fill('200');
  await expect(page.getByText('aqui 200 BPM')).toBeVisible();
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await page
    .getByRole('region', { name: 'Partitura', exact: true })
    .getByRole('button', { name: 'Começar' })
    .click();
  await expect(page.locator('.reading-outcome')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /^Estudo nº 2, Allegro/ }).click();
  await expect(page.getByLabel('Andamento (♩ por minuto)')).toHaveValue('80');
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('text', { hasText: '\uE1E7' })).toHaveCount(1);
  await expect(paper.locator('text', { hasText: 'dim.' })).toHaveCount(1);
  await page.getByRole('button', { name: /^Estudo nº 1, Vivace/ }).click();
  await expect(page.getByLabel('Andamento (♩. por minuto)')).toHaveValue('200');
});

test('a technique book fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/aquecimento');
  const run = Array.from({ length: 24 }, (_, i) => `${'cdefgab'[i % 7]}#4t`).join(' ');
  await page.getByLabel('Arquivo do livro').setInputFiles({
    name: 'livro.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        ...technique,
        pieces: [{ number: '1', title: 'Fusas', meter: '6/8', right: run, left: 'R' }],
      }),
    ),
  });
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-notehead').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // A crowded bar gets smaller instead of losing its last notes.
  const inside = await page.evaluate(() => {
    const paper = document.querySelector('.reading-paper svg')!.getBoundingClientRect();
    return [...document.querySelectorAll('.reading-paper .vf-notehead')].every(
      head => head.getBoundingClientRect().right < paper.right,
    );
  });
  expect(inside).toBe(true);
});
