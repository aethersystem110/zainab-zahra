import { expect, test } from '@playwright/test';
import { atRest, middle, open, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => !isMobile, 'These tests need a finger.');

test('a finger turns the deck, and a tap opens the painting', async ({ page }) => {
  await open(page);
  const before = await title(page);
  const { x, y } = await middle(page);
  const touch = await page.context().newCDPSession(page);
  const at = (type: string, dy: number) =>
    touch.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
    });
  await at('touchStart', 0);
  for (let dy = 0; dy >= -180; dy -= 20) await at('touchMove', dy);
  await at('touchEnd', 0);
  await atRest(page);
  expect(await title(page)).not.toBe(before);
  const next = await middle(page);
  await page.touchscreen.tap(next.x, next.y);
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
});

test('nothing sticks out of the window, so the page cannot be pushed sideways', async ({ page }) => {
  for (const address of ['./', './about/', './?plain']) {
    await page.goto(address);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
  }
});
