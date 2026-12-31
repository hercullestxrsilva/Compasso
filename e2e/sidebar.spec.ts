import { expect, test } from '@playwright/test';
import { mainHeading } from './helpers';

// Headless browsers hide the scroll bars; on a computer they take room from the menu.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test('the side menu never cuts its labels nor scrolls sideways, also with a scroll bar', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'On touch screens the scroll bar floats over the menu.');
  await page.goto('/#/hoje');
  await expect(mainHeading(page)).toHaveText('Hoje, ao piano.');
  for (const [width, height] of [
    [720, 900],
    [916, 803],
    [916, 500],
    [1180, 700],
    [1181, 600],
    [1366, 768],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const cut = await page.locator('#app-sidebar').evaluate(menu => {
      const edge = menu.getBoundingClientRect().left + menu.clientWidth;
      return {
        sideways: menu.scrollWidth - menu.clientWidth,
        labels: [...menu.querySelectorAll('nav button, .settings-nav, .study-clock button')]
          .filter(b => {
            const text = document.createRange();
            text.selectNodeContents(b);
            const box = b.getBoundingClientRect(),
              { left, right } = text.getBoundingClientRect();
            return box.right > edge || right > box.right || left < box.left;
          })
          .map(b => b.textContent),
      };
    });
    expect(cut, `${width}×${height}`).toEqual({ sideways: 0, labels: [] });
  }
  // The last item is still within reach in a low window.
  await page.setViewportSize({ width: 916, height: 500 });
  await page.getByRole('button', { name: 'Preferências e dados', exact: true }).click();
  await expect(mainHeading(page)).toHaveText('Preferências e dados');
});
