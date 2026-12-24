import { expect, test, type Page } from '@playwright/test';
import { atRest, middle, open, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => !isMobile, 'These tests need a finger.');

/** Pushes the painting in front upwards with one finger. */
const swipe = async (page: Page, steps = 9): Promise<void> => {
  const { x, y } = await middle(page);
  const touch = await page.context().newCDPSession(page);
  const at = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] });
  await at('touchStart', 0);
  for (let i = 1; i <= steps; i++) await at('touchMove', -20 * i);
  await at('touchEnd', 0);
};

test('a finger turns the deck, and a tap opens the painting', async ({ page }) => {
  await open(page);
  const before = await title(page);
  await swipe(page);
  await atRest(page);
  expect(await title(page)).not.toBe(before);
  const next = await middle(page);
  await page.touchscreen.tap(next.x, next.y);
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test.describe('while everything moves', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, viewport: { width: 320, height: 560 }, deviceScaleFactor: 1 });

  test('a finger that comes right after a painting was closed turns the deck as well', async ({ page }) => {
    await open(page);
    const before = await title(page);
    const { x, y } = await middle(page);
    await page.touchscreen.tap(x, y);
    await atRest(page);
    await page.getByRole('button', { name: 'Close' }).tap();
    await swipe(page, 24);
    await atRest(page);
    expect(await title(page)).not.toBe(before);
  });
});

test('nothing sticks out of the window, so the page cannot be pushed sideways', async ({ page }) => {
  for (const address of ['./', './about/', './?plain']) {
    await page.goto(address);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
  }
});
