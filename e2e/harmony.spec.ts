import { expect, test, type Page } from '@playwright/test';
import { mainHeading, mainNav } from './helpers';
import { plugPiano, press } from './piano';

const drill = (page: Page) => page.locator('.drill');
/** The chords a question accepts, as the app itself works them out from the round on screen. */
const answersOf = (page: Page, id: string, key: string) =>
  drill(page).evaluate(
    async (element, [id, key]) => {
      const [drills, kit, music] = [
        '/src/harmony/drills.ts',
        '/src/harmony/kit.ts',
        '/src/sightreading/music.ts',
      ];
      const { questionsOf } = await import(/* @vite-ignore */ drills);
      const { onKeyboard } = await import(/* @vite-ignore */ kit);
      const { midiOf } = await import(/* @vite-ignore */ music);
      return questionsOf(id, key, Number((element as HTMLElement).dataset.seed)).map(
        (q: { kind: string; answers?: unknown[]; notes?: unknown[]; options?: string[]; answer?: number }) =>
          q.kind === 'play'
            ? onKeyboard(q.answers![0]).map(midiOf)
            : q.kind === 'notes'
              ? q.notes!.map(midiOf)
              : q.options![q.answer!],
      ) as (number[] | string)[];
    },
    [id, key],
  );
const readings = (page: Page) =>
  page.evaluate(async () => {
    const dbModule = '/src/db.ts';
    const { db } = await import(/* @vite-ignore */ dbModule);
    return { readings: await db.readings.toArray(), sessions: await db.sessions.toArray() };
  });

test('Harmonia teaches a level: ideas, chords to see and hear, and exercises in any key', async ({
  page,
}) => {
  await page.goto('/');
  if (await page.getByRole('button', { name: 'Abrir menu' }).isVisible())
    await page.getByRole('button', { name: 'Abrir menu' }).click();
  await mainNav(page).getByRole('button', { name: 'Harmonia' }).click();
  await expect(mainHeading(page)).toHaveText('Harmonia e jazz');
  // It starts at the foundations; each track has its own levels.
  await expect(page.getByRole('heading', { name: 'Nível 1 · Notas e intervalos' })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(3);
  await page.getByRole('group', { name: 'Trilhas' }).getByRole('button', { name: 'Harmonia' }).click();
  await expect(page).toHaveURL(/#\/harmonia\/campo-triades\/C$/);
  await expect(page.getByRole('tab')).toHaveCount(6);

  // The board shows a chord on its keyboard, with its notes.
  const board = page.locator('.chord-board');
  await board.getByRole('button', { name: /^Dm, IIm/ }).click();
  await expect(board.getByRole('status')).toHaveText('Dm · menor · Ré – Fá – Lá');
  await expect(board.locator('.piano-keys .hint')).toHaveCount(3);
  await board.getByRole('button', { name: 'Ouvir em sequência' }).click();
  await expect(board.getByRole('button', { name: 'Parar' })).toBeVisible();
  await board.getByRole('button', { name: 'Parar' }).click();

  // Another key changes the chords, the score and the address.
  await page.getByRole('combobox', { name: 'Tom' }).selectOption('Bb');
  await expect(page).toHaveURL(/#\/harmonia\/campo-triades\/Bb$/);
  await expect(board.getByRole('button', { name: /^Cm, IIm/ })).toBeVisible();
  await expect(
    page.getByRole('img', { name: /Subir e descer o campo · Si♭ maior.*Cifras: B♭, Cm, Dm/ }),
  ).toBeVisible();

  // The next level opens at its first exercise, and the menu comes back to the same place.
  await page.getByRole('tab', { name: /Acordes com sétima/ }).click();
  await expect(page).toHaveURL(/#\/harmonia\/campo-tetrades\/Bb$/);
  await expect(page.getByRole('heading', { name: 'Nível 2 · Acordes com sétima' })).toBeVisible();
  await page.goto('/#/hoje');
  await page.goto('/#/harmonia');
  await expect(page.getByRole('heading', { name: 'Nível 2 · Acordes com sétima' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Tom' })).toHaveValue('Bb');
});

test('a score of Harmonia is checked by the piano and leads to the next exercise', async ({ page }) => {
  await plugPiano(page);
  await page.goto('/#/harmonia/ouvido-tetrades/C');
  await page.goto('/#/harmonia/um-quatro-cinco/C');
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  const steps = await page.evaluate(async () => {
    const modules = ['/src/harmony/course.ts', '/src/sightreading/book.ts', '/src/sightreading/music.ts'];
    const [{ harmonyBook, exerciseById }, { exerciseOf }, { midiOf }] = await Promise.all(
      modules.map(m => import(/* @vite-ignore */ m)),
    );
    const { events } = exerciseOf(harmonyBook(exerciseById('um-quatro-cinco'), 'C').pieces[0]);
    const at = new Map<number, number[]>();
    for (const { tick, pitches } of events) at.set(tick, [...(at.get(tick) ?? []), ...pitches.map(midiOf)]);
    return [...at.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, keys]) => keys);
  });
  for (const midi of steps) await press(page, midi);
  await expect(page.locator('.reading-score-number')).toContainText('100%');
  await expect(page.locator('.exercise-card.active')).toContainText('melhor 100%');
  await expect(page.locator('.exercise-card.active').getByLabel('feito')).toBeVisible();
  const { readings: saved, sessions } = await readings(page);
  expect(saved).toEqual([
    expect.objectContaining({ use: 'harmony', piece: 'um-quatro-cinco.C', score: 100 }),
  ]);
  expect(sessions[0]).toMatchObject({
    title: 'Harmonia e jazz',
    note: '1 exercício de harmonia, 100% em média',
  });

  await page.getByRole('button', { name: 'Próximo exercício' }).click();
  await expect(page).toHaveURL(/#\/harmonia\/quatro-acordes\/C$/);
  await expect(page.getByRole('heading', { name: /I–V–VI–IV · Dó maior/ })).toBeVisible();
});

test('a round of chords on the piano: a wrong note, a hint and the result', async ({ page }) => {
  await plugPiano(page);
  await page.goto('/#/harmonia/toque-tetrades/F');
  await page.getByRole('button', { name: 'Conectar piano' }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByText('1 de 8')).toBeVisible();
  const chords = (await answersOf(page, 'toque-tetrades', 'F')) as number[][];

  // The first one with a wrong key, that the round forgives but remembers.
  const wrong = [60, 61, 62, 63, 64].find(key => !chords[0].some(k => k % 12 === key % 12))!;
  await press(page, wrong);
  await expect(drill(page).getByRole('status')).toContainText('não faz parte deste acorde');
  // The second with a hint; the others an octave lower.
  for (const [i, chord] of chords.entries()) {
    await expect(page.getByText(`${i + 1} de 8`)).toBeVisible();
    if (i === 1) {
      await page.getByRole('button', { name: 'Dica' }).click();
      await expect(drill(page).getByRole('status')).toContainText('Dica:');
    }
    for (const key of chord) await press(page, key - 12);
    // After a mistake the answer stays for a while before the next one.
    if (i === 0) await expect(drill(page).getByRole('status')).toContainText('Veja:');
  }
  await expect(page.locator('.reading-score-number')).toContainText('75%');
  await expect(page.locator('.reading-score-number')).toContainText('6 de 8 de primeira');
  await expect(drill(page)).toContainText('Para rever:');
  const { readings: saved } = await readings(page);
  expect(saved).toEqual([
    expect.objectContaining({ use: 'harmony', piece: 'toque-tetrades.F', score: 75, bars: 8, right: 6 }),
  ]);
  await expect(page.getByRole('button', { name: 'Outra rodada' })).toBeVisible();
});

test('questions by ear are answered on the screen, and leaving in the middle keeps the time only', async ({
  page,
}) => {
  await page.goto('/#/harmonia/ouvido-triades/G');
  await page.getByRole('button', { name: 'Começar' }).click();
  const answers = (await answersOf(page, 'ouvido-triades', 'G')) as string[];
  for (const [i, answer] of answers.entries()) {
    await expect(page.getByText(`${i + 1} de 8`)).toBeVisible();
    await drill(page)
      .getByRole('group', { name: 'Respostas' })
      .getByRole('button', { name: answer, exact: true })
      .click();
    await expect(drill(page).getByRole('status')).toContainText('Certo!');
    // The next one comes by itself.
  }
  await expect(page.locator('.reading-score-number')).toContainText('100%');

  await page.getByRole('button', { name: 'Outra rodada' }).click();
  await expect(page.getByText('1 de 8')).toBeVisible();
  await page.getByRole('button', { name: 'Parar' }).click();
  await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible();
  expect((await readings(page)).readings).toHaveLength(1);
});

test('with an acoustic piano the student compares the answer', async ({ page }) => {
  await page.goto('/#/harmonia/dominante-de/D');
  await page.getByRole('button', { name: 'Eu mesmo avalio' }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(drill(page).locator('.piano-keys')).toBeHidden();
  await page.getByRole('button', { name: 'Ver resposta' }).click();
  await expect(drill(page).locator('.piano-keys .hint')).toHaveCount(4);
  await page.getByRole('button', { name: 'Acertei' }).click();
  await expect(page.getByText('2 de 8')).toBeVisible();
  await page.getByRole('button', { name: 'Ver resposta' }).click();
  await page.getByRole('button', { name: 'Errei' }).click();
  await expect(drill(page).getByRole('status')).toContainText('Veja:');
});

test.describe('on a phone in portrait', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the levels scroll by themselves, with the open one in sight', async ({ page }) => {
    await page.goto('/#/harmonia/bossa/Db');
    const open = page.getByRole('tab', { selected: true });
    await expect(open).toContainText('Cores do jazz');
    await expect(open).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByRole('button', { name: 'Jazz', exact: true })).toBeInViewport({ ratio: 0.9 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test('the circle of fifths shows each key, changes the lesson and asks for places without names', async ({
  page,
}) => {
  await page.goto('/#/harmonia/ache-no-circulo/C');
  const circle = page.getByRole('group', { name: 'Círculo das quintas' });
  await expect(circle.getByRole('button')).toHaveCount(12);
  await circle.getByRole('button', { name: /^Ré maior/ }).click();
  const about = page.locator('.circle-about');
  await expect(about).toContainText('2♯ (Fá♯ e Dó♯)');
  await expect(about).toContainText('Si menor');
  await about.getByRole('button', { name: 'Estudar em Ré maior' }).click();
  await expect(page).toHaveURL(/#\/harmonia\/ache-no-circulo\/D$/);

  await drill(page).getByRole('button', { name: 'Começar' }).click();
  const answers = (await answersOf(page, 'ache-no-circulo', 'D')) as string[];
  const names = await page.evaluate(async () => {
    const modules = ['/src/harmony/chords.ts', '/src/sightreading/music.ts'];
    const [{ circleKeys }, { keyName }] = await Promise.all(modules.map(m => import(/* @vite-ignore */ m)));
    return circleKeys.map(keyName) as string[];
  });
  const places = drill(page).getByRole('group', { name: 'Respostas' }).getByRole('button');
  for (const [i, answer] of answers.entries()) {
    await expect(page.getByText(`${i + 1} de 8`)).toBeVisible();
    await expect(drill(page).locator('.drill-prompt')).toHaveText(answer);
    // No name gives the answer away before it is found.
    await expect(places.first()).toHaveAccessibleName('Posição 12 do relógio');
    const at = names.indexOf(answer);
    if (!i) await places.nth((at + 1) % 12).click();
    await places.nth(at).click();
    await expect(drill(page).getByRole('status')).toContainText(i ? 'Certo!' : 'Veja:');
    if (!i) await drill(page).getByRole('button', { name: 'Próxima' }).click();
  }
  await expect.poll(async () => (await readings(page)).readings[0]?.score).toBe(88);
  expect((await readings(page)).readings[0]).toMatchObject({ book: 'harmonia', piece: 'ache-no-circulo.D' });
});

test('a phrase is heard and played back, note by note, on the piano', async ({ page }) => {
  await plugPiano(page);
  await page.goto('/#/harmonia/eco/F');
  await drill(page).getByRole('button', { name: 'Conectar piano' }).click();
  await drill(page).getByRole('button', { name: 'Começar' }).click();
  const answers = (await answersOf(page, 'eco', 'F')) as number[][];
  await expect(drill(page).getByRole('button', { name: 'Ouvir de novo' })).toBeVisible();
  for (const [i, keys] of answers.entries()) {
    await expect(page.getByText(`${i + 1} de 8`)).toBeVisible();
    if (!i) {
      await press(page, keys[0] + 1);
      await expect(drill(page).getByRole('status')).toContainText('não é a próxima nota');
    }
    // An octave lower is the same phrase.
    for (const key of keys) await press(page, key - 12);
  }
  await expect.poll(async () => (await readings(page)).readings[0]?.score).toBe(88);
});

test('an exercise done days ago comes back to be reviewed', async ({ page }) => {
  await page.goto('/#/harmonia');
  await expect(page.getByText('Para rever hoje')).toHaveCount(0);
  await page.evaluate(async () => {
    const dbModule = '/src/db.ts';
    const { db } = await import(/* @vite-ignore */ dbModule);
    const createdAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const reading = {
      id: crypto.randomUUID(),
      createdAt,
      book: 'harmonia',
      piece: 'graus.Bb',
      score: 70,
      use: 'harmony',
    };
    await db.readings.add(reading);
  });
  await page.getByRole('button', { name: 'Que grau é? · Si♭ maior' }).click();
  await expect(page).toHaveURL(/#\/harmonia\/graus\/Bb$/);
});
