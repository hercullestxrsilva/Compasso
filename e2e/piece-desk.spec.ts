import { expect, test, type Page } from '@playwright/test';
import { addPiece, mainHeading } from './helpers';
import { plugPiano, pressAt } from './piano';

const desk = (page: Page) => page.getByRole('region', { name: 'Partitura' });
const start = (page: Page) => page.getByRole('button', { name: 'Começar', exact: true }).click();
const PRELUDE = 'Pequeno prelúdio em dó maior, BWV 939';

/** No part of the page is cut or leaves a horizontal scroll. */
async function expectNothingWider(page: Page) {
  const wide = await page.evaluate(() => {
    const edge = document.documentElement.clientWidth;
    return [
      ...document.querySelectorAll('main .panel, main .panel button, main .panel li, main .panel select'),
    ]
      .filter(e => {
        const panel = e.closest('.panel')!.getBoundingClientRect(),
          box = e.getBoundingClientRect();
        return box.width && (box.right > edge + 1 || box.right > panel.right + 1);
      })
      .map(e => `${e.tagName} ${e.textContent?.slice(0, 40)}`);
  });
  expect(wide).toEqual([]);
}

/** The keys of some bars of the piece on the desk, at 72 BPM; `slips` play a wrong key first in those bars. */
async function perform(
  page: Page,
  { from = 1, to = 16, slips = [] as number[], slow = [] as number[] } = {},
) {
  const notes = await page.evaluate(
    async ([from, to]) => {
      const load = (name: string) => import(/* @vite-ignore */ `/src/sightreading/${name}.ts`);
      const [{ includedPieces }, { exerciseOf }, { targetsOf }] = await Promise.all(
        ['included', 'book', 'generator'].map(load),
      );
      const whole = targetsOf(exerciseOf(includedPieces[0].notes)) as { midi: number; tick: number }[];
      return whole
        .map(({ midi, tick }) => ({ midi, tick, bar: Math.floor(tick / 16) + 1 }))
        .filter(({ bar }) => bar >= from && bar <= to);
    },
    [from, to],
  );
  const keys: { midi: number; at: number }[] = [];
  let now = 0,
    before = notes[0].tick,
    inBar = 0,
    bar = 0;
  for (const note of notes) {
    now += (note.tick - before) * (60_000 / 72 / 4) * (slow.includes(note.bar) ? 2 : 1);
    before = note.tick;
    inBar = note.bar === bar ? inBar + 1 : 0;
    bar = note.bar;
    // The third and the fifth notes of a hard bar are a tone too high, and stay wrong.
    const wrong = slips.includes(bar) && (inBar === 2 || inBar === 4);
    keys.push({ midi: note.midi + (wrong ? 2 : 0), at: now });
  }
  await pressAt(page, keys);
}

test('a piece is played whole, and its hardest bars become passages to practise', async ({ page }, info) => {
  await plugPiano(page);
  await page.goto('/#/praticar');
  await expect(mainHeading(page)).toHaveText('Hora de praticar');
  await page.getByRole('button', { name: 'Tocar uma peça inteira' }).click();
  const choose = page.getByRole('dialog', { name: 'Que peça você vai tocar?' });
  await expect(choose.getByText('Mutopia')).toBeVisible();
  await choose.getByRole('button', { name: PRELUDE }).click();
  await expect(choose).toBeHidden();
  await expect(page).toHaveURL(/#\/praticar\/piece/);
  await expect(page.getByLabel('O que vamos estudar?')).toHaveValue(/^piece:/);
  await expect(page.getByRole('button', { name: 'Livre' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: new RegExp(PRELUDE) })).toBeVisible();
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-1.png`, fullPage: true });

  await start(page);
  await perform(page, { slips: [5, 6, 14], slow: [10] });
  const map = page.getByRole('region', { name: 'Compasso por compasso' });
  await expect(map).toBeVisible();
  await expect(map.getByRole('listitem').filter({ hasText: 'Compasso 1:' })).toContainText('100%');
  const found = page.getByRole('region', { name: 'Onde concentrar o estudo' });
  await expect(found.getByRole('listitem')).toHaveCount(3);
  await expect(found.getByRole('button', { name: 'Praticar compassos 5 e 6' })).toBeVisible();
  await expect(found.getByRole('button', { name: 'Praticar compassos 10 e 11' })).toBeVisible();
  await expect(found.getByRole('button', { name: 'Praticar compassos 14 e 15' })).toBeVisible();
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-2.png`, fullPage: true });

  await expectNothingWider(page);

  // One of them on the desk: only its bars, and the tempo of the whole piece made slower.
  await found.getByRole('button', { name: 'Praticar compassos 5 e 6' }).click();
  await expect(page.getByRole('img', { name: /Compassos 5 e 6/ })).toBeVisible();
  const passages = page.getByRole('group', { name: 'O que tocar' });
  await expect(passages.getByRole('button', { name: /Compassos 5 a 6, 0 de 3/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  for (const turn of [1, 2, 3]) {
    if (turn === 1) await start(page);
    else await page.getByRole('button', { name: 'Repetir', exact: true }).click();
    await perform(page, { from: 5, to: 6 });
    await expect(
      passages.getByRole('button', {
        name: turn < 3 ? `Compassos 5 a 6, ${turn} de 3 vezes seguidas` : 'Compassos 5 a 6, pronto',
      }),
    ).toBeVisible();
    // A click right after the end is taken for one on "Cancelar".
    await page.waitForTimeout(750);
    if (process.env.SHOTS && turn === 2)
      await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-3.png`, fullPage: true });
  }
  // Ready: the main button now leads to the next one.
  await desk(page)
    .getByRole('button', { name: /^Praticar compassos 1/ })
    .click();
  await expect(page.getByRole('img', { name: /Compassos 1[04] e 1[15]/ })).toBeVisible();

  // The whole piece again, better: what changed is told, and what is firm leaves the list.
  await passages.getByRole('button', { name: /^Peça inteira/ }).click();
  await start(page);
  await perform(page, { slips: [14] });
  await expect(map.getByText(/Compassos 5 e 6: \d+% antes, 100% agora/)).toBeVisible();
  await expect(found.getByRole('listitem')).toHaveCount(1);

  // The passages stay with the piece as trechos, and the time in the history of each one.
  const stored = await page.evaluate(async () => {
    const path = '/src/db.ts';
    const { db } = await import(/* @vite-ignore */ path);
    return {
      pieces: (await db.pieces.toArray()).map((p: { title: string }) => p.title),
      segments: (await db.segments.toArray()).map((s: { measures: string }) => s.measures).sort(),
      sessions: (await db.sessions.toArray())
        .map((s: { kind: string; title: string; note: string }) => `${s.kind}: ${s.title}`)
        .sort(),
    };
  });
  expect(stored.pieces).toEqual([PRELUDE]);
  expect(stored.segments).toHaveLength(2);
  expect(stored.segments).toContain('5–6');
  expect(stored.sessions).toContain(`segment: Compassos 5 e 6 · ${PRELUDE}`);
  expect(stored.sessions).toContain(`piece: Peça inteira · ${PRELUDE}`);
});

test('a piece of the repertoire gets its notes, and what was played until “Terminei” is judged', async ({
  page,
}) => {
  await plugPiano(page);
  await addPiece(page, 'Prelúdio BWV 939 (Bach)');
  await expect(page.getByRole('button', { name: 'Tocar inteira' })).toHaveCount(0);
  await page.goto('/#/praticar');
  await page.getByRole('button', { name: 'Tocar uma peça inteira' }).click();
  await page.getByRole('dialog').getByRole('button', { name: PRELUDE }).click();
  // The piece that was there is used: no second one.
  await expect(page.getByLabel('O que vamos estudar?').locator('option:checked')).toHaveText(
    /Prelúdio BWV 939 \(Bach\)|Peça inteira/,
  );
  await start(page);
  await perform(page, { to: 6, slips: [3] });
  await page.getByRole('button', { name: 'Terminei' }).click();
  await expect(page.getByText('Você tocou até o compasso 6.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Praticar compassos 3 e 4' }).first()).toBeVisible();

  // Something else on the keyboard is not taken for the piece.
  await page
    .getByRole('button', { name: /Tocar de novo|Repetir/ })
    .first()
    .click();
  if (await page.getByRole('button', { name: 'Começar', exact: true }).isVisible()) await start(page);
  await pressAt(
    page,
    Array.from({ length: 30 }, (_, i) => ({ midi: 90 + (i % 5), at: i * 200 })),
  );
  await page.getByRole('button', { name: 'Terminei' }).click();
  await expect(page.getByText(/Não reconheci esta peça/)).toBeVisible();

  // The metronome of before is one touch away, and the choice is remembered.
  await page.getByRole('button', { name: 'Usar só o metrônomo' }).click();
  await expect(page.locator('.practice-console')).toBeVisible();
  await page.reload();
  await expect(page.locator('.practice-console')).toBeVisible();
  await page.getByRole('button', { name: 'Conferir com o piano' }).click();
  await expect(desk(page)).toBeVisible();
});

test('a piece comes from a file, and its repeats are followed', async ({ page }) => {
  await plugPiano(page);
  // As the import of a folder names it.
  await addPiece(page, '7) Valsa-da-Chuva');
  await page.goto('/#/praticar');
  await page.getByRole('button', { name: 'Tocar uma peça inteira' }).click();
  const choose = page.getByRole('dialog', { name: 'Que peça você vai tocar?' });
  await choose
    .getByLabel('Arquivo da peça')
    .setInputFiles({ name: 'outra.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.getByText(/não é um livro de leitura do Compasso/)).toBeVisible();
  const book = {
    format: 'compasso-leitura',
    version: 1,
    title: 'Valsa da Chuva',
    composer: 'Ana Lima',
    pieces: [
      {
        number: '1',
        title: 'Valsa da Chuva',
        meter: '4/4',
        right: 'c4 d4 e4 g4 |: c5 b4 a4 g4 | f4 a4 g4 e4 |1 d4 e4 f4 b4 :|2 c4 g4 c5 r | e5 d5 c5h',
        left: 'c3h g2h |: a2h e3h | f2h c3h |1 b2h g2h :|2 c3h e3h | g2h c3h',
      },
    ],
  };
  await choose.getByLabel('Arquivo da peça').setInputFiles({
    name: 'valsa.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(book)),
  });
  await expect(choose).toBeHidden();
  await expect(page.getByText('As notas foram para “7) Valsa-da-Chuva”')).toBeVisible();
  await expect(page.getByText(/com ou sem as repetições/)).toBeVisible();
  await start(page);
  // Bars 2 to 4, then 2, 3 and the ending of the second time, with a slip in bar 3.
  const targets = await page.evaluate(async notes => {
    const load = (name: string) => import(/* @vite-ignore */ `/src/sightreading/${name}.ts`);
    const [{ exerciseOf }, { targetsOf }] = await Promise.all(['book', 'generator'].map(load));
    return targetsOf(exerciseOf(notes)) as { midi: number; tick: number }[];
  }, book.pieces[0]);
  await pressAt(
    page,
    [1, 2, 3, 4, 2, 3, 5, 6].flatMap((bar, place) =>
      targets
        .filter(({ tick }) => Math.floor(tick / 16) === bar - 1)
        .map(({ midi, tick }) => ({
          midi: midi + (place === 5 && tick % 16 >= 8 && midi > 60 ? 1 : 0),
          at: (16 * place + (tick % 16)) * 200,
        })),
    ),
  );
  const map = page.getByRole('region', { name: 'Compasso por compasso' });
  await expect(map.getByRole('listitem').filter({ hasText: '100%' })).toHaveCount(5);
  const found = page.getByRole('region', { name: 'Onde concentrar o estudo' });
  await expect(found.getByRole('listitem')).toHaveCount(1);
  await expect(found.getByRole('listitem')).toContainText('2 notas erradas');
  await expect(found).not.toContainText('parada');
  // One piece in the repertoire, and no book among the ones to read from.
  const stored = await page.evaluate(async () => {
    const path = '/src/db.ts';
    const { db } = await import(/* @vite-ignore */ path);
    return [await db.pieces.count(), await db.readingBooks.count()];
  });
  expect(stored).toEqual([1, 0]);
});

test('without MIDI, the student marks the hard bars', async ({ page }) => {
  await page.goto('/#/praticar');
  await page.getByRole('button', { name: 'Tocar uma peça inteira' }).click();
  await page.getByRole('dialog').getByRole('button', { name: PRELUDE }).click();
  await page.getByRole('button', { name: 'Eu mesmo avalio' }).click();
  await start(page);
  await page.getByRole('button', { name: 'Terminei' }).click();
  await page.getByRole('button', { name: 'Compasso 7', exact: true }).click();
  await page.getByRole('button', { name: 'Compasso 8', exact: true }).click();
  await page.getByRole('button', { name: 'Separar trechos' }).click();
  // The main button ignores a click right after “Terminei”.
  await page.waitForTimeout(750);
  await page.getByRole('button', { name: 'Praticar compassos 7 e 8' }).first().click();
  await expect(page.getByRole('img', { name: /Compassos 7 e 8/ })).toBeVisible();
});

test('the desk of a piece fits a phone, from the choice to the passages', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await plugPiano(page);
  await page.goto('/#/praticar');
  await page.getByRole('button', { name: 'Tocar uma peça inteira' }).click();
  await page.getByRole('dialog').getByRole('button', { name: PRELUDE }).click();
  await start(page);
  await perform(page, { slips: [5, 6, 14], slow: [10] });
  const found = page.getByRole('region', { name: 'Onde concentrar o estudo' });
  // The result comes into view by itself, and nothing is wider than the screen.
  await expect(found.getByRole('button', { name: 'Praticar compassos 5 e 6' })).toBeInViewport();
  if (process.env.SHOTS)
    await page.screenshot({
      path: `${process.env.SHOTS}/${test.info().project.name}-phone.png`,
      fullPage: true,
    });
  await expectNothingWider(page);
});
