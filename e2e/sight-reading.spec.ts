import { expect, test, type Page } from '@playwright/test';
import { countRows, mainHeading, mainNav } from './helpers';
import { plugPiano, press } from './piano';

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

/** Written for this test. */
const notebook = {
  format: 'compasso-leitura',
  version: 1,
  title: 'Caderno de teste',
  pieces: [
    {
      number: '1',
      title: 'Subida',
      meter: '4/4',
      signature: ['c#'],
      tempo: { text: 'Andante', figure: 'q', bpm: 200 },
      right: '{mf} (c4/1 d4 e4h) | 3/4 f4h.> | 4/4 c4w :|',
      left: 'c3w/5 | 3/4 R | 4/4 [e3,g3]w :|',
    },
    { number: '2', title: 'Descida', meter: '3/4', right: 'g4 | f4 e4 d4 | c4h', left: 'r | R | c3h' },
  ],
};
/** The figures on the page: rests are drawn as note heads too. */
const drawn = (page: Page) => page.locator('.reading-paper[data-drawn="true"] .vf-notehead');
const addBook = (page: Page, content: string) =>
  page
    .getByLabel('Arquivo do livro')
    .setInputFiles({ name: 'livro.json', mimeType: 'application/json', buffer: Buffer.from(content) });

test('reads the pieces of a book, one after the other', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await plugPiano(page);
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  await expect(page.getByText('Leia as peças de um livro, uma a uma.')).toBeVisible();
  await expect(stage(page)).toHaveCount(0);
  await addBook(page, '{"oi":1}');
  await expect(page.getByText('Este arquivo não é um livro de leitura do Compasso.')).toBeVisible();
  await addBook(page, JSON.stringify(notebook));
  await expect(page.getByRole('heading', { name: '1 · Subida' })).toBeVisible();
  await expect(page.getByText('Andante, ♩ = 200')).toBeVisible();
  await expect(drawn(page)).toHaveCount(9);

  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('.reading-piece select')).toBeDisabled();
  // C is sharp in the key signature.
  await press(page, 60);
  await expect(page.getByText('Você tocou Dó. Olhe a nota de novo.')).toBeVisible();
  for (const midi of [61, 49, 62, 64, 65, 61, 52, 55]) await press(page, midi);
  await expect(page.locator('.reading-outcome')).toContainText('75%');
  await expect(page.getByText('1 de 2 peças lidas.')).toBeVisible();
  await expect(page.locator('.reading-history li')).toContainText('nº 1 · Subida');

  // The same piece again is no longer first sight, even on another visit.
  await page.reload();
  await expect(page.getByRole('heading', { name: '1 · Subida' })).toBeVisible();
  await expect(page.getByText('2ª vez nesta peça.')).toBeVisible();

  await page.getByRole('button', { name: 'Próxima peça' }).click();
  await expect(page.getByRole('heading', { name: '2 · Descida' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Próxima peça' })).toBeDisabled();
  await page.getByText('Personalizar exercício').click();
  await page.getByRole('combobox', { name: 'Mãos' }).selectOption('left');
  await expect(drawn(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Remover livro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remover livro' }).click();
  await expect(page.getByText('Leia as peças de um livro, uma a uma.')).toBeVisible();
  expect(await countRows(page)).toMatchObject({ readings: 1, sessions: 1, readingBooks: 0 });
  await page.getByRole('button', { name: 'Gerada pelo app' }).click();
  await expect(page.locator('.reading-level select')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a piece that changes meter is read with the metronome, at a part of its tempo', async ({ page }) => {
  await plugPiano(page);
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  await addBook(page, JSON.stringify(notebook));
  await page.getByRole('button', { name: 'Com metrônomo' }).click();
  await page.getByText('Personalizar exercício').click();
  await page.getByLabel('Andamento').selectOption({ label: '80% do livro' });
  await expect(page.getByText('aqui 160 BPM')).toBeVisible();
  await expect(page.getByText('toque direto, sem as repetições')).toBeVisible();
  const from = Date.now();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('.reading-outcome')).toContainText('8 não tocadas', { timeout: 20_000 });
  // 4 beats of count-in and 11 of music, at 160 BPM.
  expect(Date.now() - from).toBeGreaterThan(5000);
  await expect(page.locator('.reading-history li')).toContainText('160 BPM');
});

test('two parts on a staff, triplets, a new clef and a new key signature are drawn and read', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await plugPiano(page);
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  const piece = {
    number: '1',
    title: 'Duas vozes',
    meter: '4/4',
    rightClef: 'bass',
    right: "(c3e3 d3e3 e3e3 f3') @g e4_ f4^! | key=f# g4w~ // c4h f4h | {più_f} [d4,g4]w",
    left: 'R | key=f# [c3~,e3]w | [c3,f3]w>',
  };
  await addBook(page, JSON.stringify({ ...notebook, pieces: [piece] }));
  // 6 + 3 + 2 heads for the right hand, a rest and 2 + 2 for the left one.
  await expect(drawn(page)).toHaveCount(16);
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('.vf-tuplet')).toHaveCount(1);
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await stage(page).getByRole('button', { name: 'Começar' }).click();
  // The held G and C are not played again; F is sharp from the second bar on.
  for (const midi of [48, 50, 52, 53, 64, 65, 67, 60, 48, 52, 66, 62, 54]) await press(page, midi);
  await expect(page.locator('.reading-outcome')).toContainText('100%');
  expect(errors).toEqual([]);
});

test('the endings of a repetition, the marks and the words of a piece stay clear of the rest', async ({
  page,
}) => {
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  const piece = {
    number: '1',
    title: 'Casas',
    meter: '2/4',
    right: '|: g4q a4 |1 b4h :|2 g4q {Da_capo_al_Fine} c5q',
    // Alone, the C has its stem up; the chords turn it, and the dot has to follow.
    left: "|: c3e'/5 [g3,c4]e' c3e'/5 [g3,c4]e' |1 c3h :|2 c3h",
  };
  await addBook(page, JSON.stringify({ ...notebook, pieces: [piece] }));
  await expect(page.getByText('toque direto, sem as repetições: a casa 1 e depois a 2')).toBeVisible();
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('.reading-score text', { hasText: /^[12]\.$/ })).toHaveText(['1.', '2.']);

  const { words, edge, gaps } = await paper.evaluate(element => {
    const texts = [...element.querySelectorAll<SVGTextElement>('.reading-score text')];
    const place = (text: SVGTextElement) =>
      new DOMPoint(+text.getAttribute('x')!, +text.getAttribute('y')!).matrixTransform(text.getScreenCTM()!);
    // The dots of a staccato in the SMuFL fonts.
    const dots = texts.filter(text => /\uE1E7/.test(text.textContent)).map(place);
    const fingers = [...element.querySelectorAll<SVGTextElement>('.reading-overlay .finger')].map(place);
    return {
      words: texts.find(text => text.textContent === 'Da capo al Fine')!.getBoundingClientRect().right,
      edge: element.getBoundingClientRect().right,
      gaps: fingers.map(finger =>
        Math.min(
          ...dots.filter(dot => Math.abs(dot.x - finger.x) < 12).map(dot => Math.abs(dot.y - finger.y)),
        ),
      ),
    };
  });
  expect(words).toBeLessThan(edge);
  expect(gaps).toHaveLength(2);
  for (const gap of gaps) expect(gap).toBeGreaterThan(15);
  expect(Math.max(...gaps)).toBeLessThan(Infinity);
});

test('two voices on the same key share one sign', async ({ page }) => {
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  const piece = {
    number: '1',
    title: 'Sinal comum',
    meter: '2/4',
    // The flat belongs to both voices; the sharp of the lower voice is under another note.
    right: 'bb4q a4q // bb4e f4e f#4e d4e | g4h',
    left: 'c3h | c3h',
  };
  await addBook(page, JSON.stringify({ ...notebook, pieces: [piece] }));
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  await expect(paper.locator('.reading-score text', { hasText: '\uE260' })).toHaveCount(1);
  await expect(paper.locator('.reading-score text', { hasText: '\uE262' })).toHaveCount(1);
});

test('a clef inside the bar stays clear of the note before it', async ({ page }) => {
  await openReading(page);
  await page.getByRole('button', { name: 'De um livro' }).click();
  const piece = {
    number: '1',
    title: 'Clave no meio',
    meter: '2/4',
    // The dots of the left hand fall together with the note that has the clef.
    right: 'g4t a4t b4t c5t b4t c5t b4t g4t @f e3t g3t b3t c4t b3t c4t b3t g3t | c3h',
    left: 'c3q c3e.. c3t | c3h',
  };
  await addBook(page, JSON.stringify({ ...notebook, pieces: [piece] }));
  const paper = page.locator('.reading-paper[data-drawn="true"]');
  const room = await paper.evaluate(element => {
    const box = (e: Element) => e.getBoundingClientRect();
    const heads = [...element.querySelectorAll('.vf-notehead')].map(box).sort((a, b) => a.left - b.left);
    // The only bass clef that comes after a note: the others open the lines.
    const [clef] = [...element.querySelectorAll('.reading-score text')]
      .filter(t => t.textContent === '\uE062')
      .map(box)
      .filter(c => c.left > heads[0].right);
    const before = heads.filter(h => h.left < clef.left).pop()!;
    return clef.left - before.right;
  });
  expect(room).toBeGreaterThan(0);
});

test('a book fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReading(page);
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'De um livro' }).click();
  await fits();
  await addBook(page, JSON.stringify(notebook));
  await expect(drawn(page)).toHaveCount(9);
  await fits();
});
