import { expect, test } from '@playwright/test';
import { atRest, open, title } from './site.ts';

// a small window, because these tests draw every step of a movement on the processor
test.use({ viewport: { width: 700, height: 460 } });

test('the opening ends, and then nothing is drawn any more', async ({ page }) => {
  await open(page);
  const before = await page.evaluate(() => window.deck!.frames());
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.deck!.frames())).toBe(before);
});

test('a painting whose address was asked for comes up opened, without the opening scene', async ({ page }) => {
  await page.goto('./');
  const slug = await page.evaluate(() => document.querySelectorAll<HTMLElement>('[data-slug]')[4]!.dataset['slug']);
  await page.goto(`./work/${slug}/`);
  await page.waitForFunction(() => window.deck !== undefined);
  expect(await page.evaluate(() => window.deck!.state().intro.brush)).toBe(1);
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await page.keyboard.press('Escape');
  await atRest(page);
  expect(await title(page)).toBe(await page.locator(`[data-slug="${slug}"] :is(h1, h2)`).first().textContent());
});

test('the page survives when the device takes the graphics card away', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
    const lose = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    lose.loseContext();
    setTimeout(() => lose.restoreContext(), 400);
  });
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('#stage')).toBeVisible();
  await atRest(page);
});
