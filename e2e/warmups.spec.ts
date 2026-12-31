import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { countRows, drag, expectPainted, fixture, mainHeading, mainNav, scoreOverlay } from './helpers';
import { plugPiano, press, pressAt } from './piano';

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

  // The same scale on the page that the app writes, where the piano checks it, and back.
  await page.getByRole('button', { name: 'Conferir no piano' }).click();
  await expect(page).toHaveURL(/#\/aquecimento\/escalas\/G-major$/);
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-notehead')).toHaveCount(58);
  await page.getByRole('tab', { name: /Minhas escalas/ }).click();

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

  // The scale of the app that was open before is still there once the collection is gone.
  await page.getByRole('tab', { name: /^Escalas/ }).click();
  await page.getByRole('button', { name: /^Lá maior/ }).click();
  await page.getByRole('tab', { name: /Czerny op\. 599/ }).click();
  await page.getByRole('button', { name: 'Nº 1', exact: true }).click();
  await page.getByRole('button', { name: 'Excluir coleção' }).click();
  const confirm = page.getByRole('dialog', { name: 'Excluir coleção?' });
  await confirm.getByRole('button', { name: 'Excluir coleção' }).click();
  // The scales and the books of the app are always there.
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Lá maior' })).toBeVisible();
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
  await expect(page.getByRole('tab')).toHaveCount(4);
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
  await page.getByRole('combobox', { name: 'Andamento' }).selectOption('40');
  await expect(page.getByText('Presto, mínima = 100 · aqui ♩ = 80')).toBeVisible();

  // Reading does not count it, and does not list the book.
  await mainNav(page).getByRole('button', { name: 'Leitura' }).click();
  await expect(page.locator('.reading-paper[data-drawn="true"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Suas leituras' })).toHaveCount(0);
  await page.getByRole('button', { name: 'De um livro' }).click();
  // Only the list of pieces: there is no other book to choose.
  await expect(page.locator('.reading-book select')).toHaveCount(1);

  await mainNav(page).getByRole('button', { name: 'Aquecimento' }).click();
  await page.getByRole('tab', { name: /Técnica de teste/ }).click();
  await page.getByRole('button', { name: 'Excluir livro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click();
  // The scales and the books of the app are always there.
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Dó maior' })).toBeVisible();
  expect(await countRows(page)).toMatchObject({ readings: 1, readingBooks: 1 });
  expect(errors).toEqual([]);
});

test('Czerny-Germer comes with the app, and a copy from a file takes its place', async ({ page }) => {
  await plugPiano(page);
  await page.goto('/#/aquecimento');
  const parts = page.getByRole('tab', { name: /Czerny-Germer/ });
  await expect(parts).toHaveText([/Parte I\s*50$/, /Parte II\s*32$/]);
  await parts.first().click();
  await expect(page).toHaveURL(/#\/aquecimento\/czerny-germer-1$/);
  await expect(page.getByRole('heading', { name: '1 · Allegro' })).toBeVisible();
  await expect(page.locator('.reading-paper[data-drawn="true"] .vf-notehead').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Excluir livro' })).toHaveCount(0);
  // The address opens a study by itself.
  await page.goto('/#/aquecimento/czerny-germer-2/32');
  await page.reload();
  await expect(page.getByRole('heading', { name: '32 · Allegretto vivace' })).toBeVisible();

  // The same title from a file is the student's book: one tab, that can be deleted, and the app's comes back.
  await page.getByLabel('Arquivo do livro').setInputFiles({
    name: 'livro.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ ...technique, title: 'Czerny-Germer, estudos selecionados · Parte I' }),
    ),
  });
  await expect(page.getByRole('heading', { name: '1 · Presto' })).toBeVisible();
  await expect(parts).toHaveCount(2);
  await page.getByRole('button', { name: 'Excluir livro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir livro' }).click();
  await expect(page.getByRole('heading', { name: 'Dó maior' })).toBeVisible();
  await parts.first().click();
  await expect(page.getByRole('heading', { name: '1 · Allegro' })).toBeVisible();
});

test('the scales of the app are checked by the piano, note by note', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await plugPiano(page);
  await page.goto('/#/aquecimento');
  await expect(page.getByRole('tab', { name: /Escalas/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Dó maior' })).toBeVisible();
  // The form keeps the key when it has it.
  await page.getByRole('button', { name: /^Fá♯ maior, 6♯/ }).click();
  await page.getByRole('button', { name: 'Menor melódica' }).click();
  await expect(page.getByRole('heading', { name: 'Fá♯ menor melódica' })).toBeVisible();
  await expect(page).toHaveURL(/#\/aquecimento\/escalas\/F%23-melodic-minor$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Fá♯ menor melódica' })).toBeVisible();

  await page.getByRole('button', { name: 'Menor harmônica' }).click();
  await page.getByRole('button', { name: /^Sol♯ menor harmônica/ }).click();
  await page.getByLabel('Extensão').selectOption('1');
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('.vf-notehead')).toHaveCount(30);
  // The leading note goes up from a sharp: one double sharp for each hand and direction.
  await expect(paper.locator('text', { hasText: '\uE263' })).toHaveCount(4);
  await page.getByText('Dedo em todas as notas').click();

  const score = page.getByRole('region', { name: 'Partitura', exact: true });
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await score.getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('fieldset.reading-setup[disabled]')).toBeVisible();
  await press(page, 80);
  await expect(page.getByText('Sol♯ é a nota certa, mas em outra oitava.')).toBeVisible();
  const up = [56, 58, 59, 61, 63, 64, 67, 68];
  for (const midi of [...up, ...up.slice(0, -1).reverse()]) {
    await press(page, midi);
    await press(page, midi - 12);
  }
  // Only the first note of each hand was corrected.
  await expect(page.locator('.reading-outcome')).toContainText('93%');
  await expect(page.locator('.reading-outcome')).toContainText('28 notas certas de primeira');
  await expect(page.getByText(/Sol♯ menor harmônica: 1 vez · última hoje · melhor 93%/)).toBeVisible();

  // Two octaves are another exercise, with its own results; the next scale follows the circle of fifths.
  await score.getByRole('button', { name: 'Próxima escala' }).click();
  await expect(page.getByRole('heading', { name: 'Ré♯ menor harmônica' })).toBeVisible();
  await page.getByRole('button', { name: /^Sol♯ menor harmônica, 5♯, melhor 93%/ }).click();
  await page.getByLabel('Extensão').selectOption('2');
  await expect(page.getByText('Sol♯ menor harmônica: ainda não tocada')).toBeVisible();
  await page.getByRole('button', { name: 'Com metrônomo' }).click();
  const tempo = page.getByLabel('Andamento (♩ por minuto)');
  await expect(tempo).toHaveValue('60');
  // Another way to write the same scale keeps the tempo just chosen.
  await tempo.fill('72');
  await page.getByLabel('Distância entre as mãos').selectOption('2');
  await expect(tempo).toHaveValue('72');
  await page.getByRole('button', { name: 'Sortear' }).click();
  await expect(page.getByRole('heading', { name: 'Sol♯ menor harmônica' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /menor harmônica$/ })).toBeVisible();

  await mainNav(page).getByRole('button', { name: 'Evolução' }).click();
  await expect(page.getByText('Aquecimento · Escalas').first()).toBeVisible();
  expect(await countRows(page)).toMatchObject({ readings: 1 });
  expect(errors).toEqual([]);
});

test('the tempo and the evenness of a scale are measured, compared and kept', async ({ page }) => {
  await plugPiano(page);
  await page.goto('/#/aquecimento/escalas/C-major');
  await page.getByRole('combobox', { name: /^Mãos/ }).selectOption('right');
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  const score = page.getByRole('region', { name: 'Partitura', exact: true }),
    outcome = page.locator('.reading-outcome'),
    before = page.getByRole('region', { name: 'Andamentos guardados' });
  await expect(before).toHaveCount(0);

  const up = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];
  const notes = [...up, ...up.slice(0, -1).reverse()];
  /** Eighth notes at a tempo, with a stop of a second before one of them. */
  const play = async (button: string, bpm: number, stop = Infinity) => {
    await expect(async () => {
      // As above: the button waits a moment after the end.
      await score.getByRole('button', { name: button }).click({ timeout: 1000 });
      await expect(page.locator('fieldset.reading-setup[disabled]')).toBeVisible({ timeout: 300 });
    }).toPass();
    await pressAt(
      page,
      notes.map((midi, i) => ({ midi, at: (i * 30_000) / bpm + (i >= stop ? 1000 : 0) })),
    );
    await expect(outcome).toContainText('29 notas certas de primeira');
  };
  await play('Começar', 60, 9);
  await expect(outcome).toContainText('♩ ≈ 60 BPM · muito regular');
  await expect(outcome).toContainText('Você parou uma vez, antes de Mi, no compasso 2.');
  await expect(outcome).toContainText('Antes de acelerar, iguale o tempo entre elas.');
  await expect(outcome).not.toContainText('Da última vez');

  await play('Repetir', 72);
  await expect(outcome).toContainText('♩ ≈ 72 BPM · muito regular');
  await expect(outcome).toContainText('Seguro e regular. Suba um pouco o andamento.');
  await expect(outcome).toContainText(
    'Da última vez: 60 BPM, variação de 0% · 1 parada. Agora foi mais rápido e mais regular.',
  );

  await page.reload();
  await expect(before.getByRole('listitem')).toHaveCount(2);
  await expect(before.getByRole('listitem').first()).toContainText('♩ ≈ 72');
  await expect(before.getByRole('listitem').last()).toContainText('mão direita · no meu tempo · 100%');
  // Another scale has its own list.
  await page.getByRole('button', { name: /^Sol maior/ }).click();
  await expect(page.getByRole('heading', { name: 'Sol maior' })).toBeVisible();
  await expect(before).toHaveCount(0);
});

test('a scale can be played in thirds, in sixths, in double thirds and in contrary motion', async ({
  page,
}) => {
  await plugPiano(page);
  await page.goto('/#/aquecimento/escalas/C-major');
  const variation = page.getByRole('combobox', { name: 'Variação' }),
    distance = page.getByLabel('Distância entre as mãos'),
    fingers = page.getByLabel(/^Dedo em todas as notas/),
    heads = page.locator('.reading-paper[data-drawn="true"] .vf-notehead'),
    score = page.getByRole('region', { name: 'Partitura', exact: true });
  await page.getByRole('combobox', { name: 'Extensão' }).selectOption('1');
  await expect(distance).toBeVisible();

  await variation.selectOption({ label: 'Terças duplas' });
  await expect(page.getByRole('heading', { name: 'Dó maior em terças duplas' })).toBeVisible();
  await expect(heads).toHaveCount(60);
  await expect(fingers).toHaveCount(0);
  await expect(page.getByText('Cada mão toca duas notas por vez. Sem dedilhado')).toBeVisible();

  await variation.selectOption({ label: 'Em sextas' });
  await expect(page.getByRole('heading', { name: 'Dó maior em sextas' })).toBeVisible();
  await expect(heads).toHaveCount(30);
  await expect(distance).toHaveCount(0);
  await expect(fingers).toBeVisible();

  await variation.selectOption({ label: 'Movimento contrário' });
  await expect(page.getByRole('heading', { name: 'Dó maior em movimento contrário' })).toBeVisible();
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await score.getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('fieldset.reading-setup[disabled]')).toBeVisible();
  const up = [60, 62, 64, 65, 67, 69, 71, 72],
    down = [60, 59, 57, 55, 53, 52, 50, 48];
  const there = up.map((right, i) => [right, down[i]]);
  for (const [right, left] of [...there, ...there.slice(0, -1).reverse()]) {
    await press(page, right);
    // Both hands leave the same key, and come back to it: once is enough for the two notes.
    if (left !== right) await press(page, left);
  }
  await expect(page.locator('.reading-outcome')).toContainText('100%');
  await expect(page.locator('.reading-outcome')).toContainText('30 notas certas de primeira');

  // The variation stays for the next key and the next day, and each one has its own results.
  await page.reload();
  await expect(page.getByText(/^Dó maior em movimento contrário: 1 vez/)).toBeVisible();
  await page.getByRole('button', { name: /^Sol maior/ }).click();
  await expect(page.getByRole('heading', { name: 'Sol maior em movimento contrário' })).toBeVisible();
  await page.getByRole('button', { name: /^Dó maior/ }).click();
  await variation.selectOption({ label: 'Em oitavas' });
  await expect(page.getByText('Dó maior: ainda não tocada')).toBeVisible();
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

test('a pickup shares its line, also after a repeat sign that divides the bar', async ({ page }) => {
  await page.goto('/#/aquecimento');
  const run = (notes: number) => Array.from({ length: notes }, (_, i) => `${'cdefgab'[i % 7]}5t`).join(' ');
  await page.getByLabel('Arquivo do livro').setInputFiles({
    name: 'livro.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        ...technique,
        pieces: [
          {
            number: '1',
            title: 'Fusas',
            meter: '6/8',
            right: `${run(4)} | ${run(24)} | ${run(20)} :| |: ${run(4)} | ${run(24)}`,
            left: 're | R | c3q. c3q :| |: re | R',
          },
          {
            number: '2',
            title: 'Vozes',
            meter: '3/2',
            right: 'c5h d5h e5h | d5h c5q rq :| |: e5q f5q | c5w.',
            left: 'c3w. | b2h c3q rq :| |: @g g4q f4q | e4w.',
          },
        ],
      }),
    ),
  });
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('.vf-notehead')).toHaveCount(82);
  // Every run starts on the same key: on the same line, their first notes have the same height.
  const [pickup, first, end, afterSign] = await paper.evaluate(el => {
    const notes = [...el.querySelectorAll('.vf-stavenote')].map(note => note.getBoundingClientRect());
    // In each bar the right hand comes first, and then one or two figures of the left hand.
    return [0, 4 + 1, 4 + 1 + 24 + 1, 4 + 1 + 24 + 1 + 20 + 2].map(n => ({
      x: notes[n].left,
      y: Math.round(notes[n].bottom),
    }));
  });
  expect(Math.abs(first.y - pickup.y)).toBeLessThan(30);
  expect(first.x).toBeGreaterThan(pickup.x);
  expect(end.y - first.y).toBeGreaterThan(100);
  expect(Math.abs(afterSign.y - end.y)).toBeLessThan(30);
  expect(afterSign.x).toBeGreaterThan(end.x);

  // Few notes before the sign: the rest does not stick to the last one.
  await page.getByRole('button', { name: /^Estudo nº 2, Vozes/ }).click();
  await expect(page.getByRole('heading', { name: '2 · Vozes' })).toBeVisible();
  await expect(paper.locator('.vf-notehead')).toHaveCount(16);
  const gap = await paper.evaluate(el => {
    const notes = [...el.querySelectorAll('.vf-stavenote')].map(note => note.getBoundingClientRect());
    // The first bar has four figures, and the second one starts with a half note, a quarter note and a rest.
    return notes[6].left - notes[5].right;
  });
  expect(gap).toBeGreaterThan(8);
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
