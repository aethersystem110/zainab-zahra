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

test('a click on a painting that is still arriving opens it at once', async ({ page }) => {
  await open(page);
  await page.mouse.move(12, 100);
  await page.mouse.wheel(0, 120);
  // the painting before it has gone from under the pointer by then
  await page.waitForFunction(() => window.deck!.state().deck.pos.x > 0.6);
  const before = await page.evaluate(() => ({ at: window.deck!.state().deck.pos.x, pictures: window.deck!.frames() }));
  await page.mouse.click(350, 260);
  // it grows as soon as it has arrived, not when the deck has come to rest. Counted in pictures, because they come slowly here
  await expect.poll(() => page.evaluate(() => window.deck!.state().open.x), { intervals: [20] }).toBeGreaterThan(0.2);
  expect(before.at).toBeLessThan(1);
  expect((await page.evaluate(() => window.deck!.frames())) - before.pictures).toBeLessThan(45);
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('the keyboard follows what opens, and returns to the link that opened it', async ({ page }) => {
  await open(page);
  const link = page.locator('#ui .caption h2 a');
  await link.focus();
  await page.keyboard.press('Enter');
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await atRest(page);
  await expect(link).toBeFocused();

  await page.getByRole('link', { name: 'About' }).focus();
  await page.keyboard.press('Enter');
  await atRest(page);
  const about = page.locator('.about-back');
  await expect(about).toBeFocused();
  await about.evaluate((node) => {
    node.style.maxHeight = '120px';
  });
  await page.keyboard.press('PageDown');
  await expect.poll(() => about.evaluate((node) => node.scrollTop)).toBeGreaterThan(20);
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
