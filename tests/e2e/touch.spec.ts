import { expect, test, type Page } from '@playwright/test';
import { atRest, fingerOn, middle, middleOf, open, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => !isMobile, 'These tests need a finger.');

/** Pushes the painting in front upwards with one finger. */
const swipe = async (page: Page, steps = 9): Promise<void> => {
  const finger = await fingerOn(page);
  await finger.down(await middle(page));
  await finger.slide(0, -20 * steps, steps);
  await finger.up();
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

test('a finger that starts on words or buttons turns the deck, and a tap there does what they say', async ({ page }) => {
  await open(page);
  const finger = await fingerOn(page);
  const pushFrom = async (css: string, dx: number, dy: number): Promise<void> => {
    const before = await title(page);
    await finger.down(await middleOf(page, css));
    await finger.slide(dx, dy);
    await finger.up();
    await atRest(page);
    expect(await title(page), css).not.toBe(before);
  };
  const state = () => page.evaluate(() => {
    const { filter, mode, tint } = window.deck!.state();
    return { filter, mode, painted: tint !== null };
  });
  for (const css of ['#ui .caption h2', '#ui .menu button:nth-of-type(2)']) await pushFrom(css, 0, -160);
  expect(await state()).toEqual({ filter: 'all', mode: 'deck', painted: false });
  await page.locator('#ui .menu button').nth(1).tap();
  await atRest(page);
  expect((await state()).filter).toBe('miniature');

  await page.locator('#ui .caption h2 a').tap();
  await atRest(page);
  for (const css of ['#ui .palette .dab:nth-of-type(3)', '#ui .tools button:last-of-type']) await pushFrom(css, -150, 0);
  expect(await state()).toEqual({ filter: 'miniature', mode: 'work', painted: false });
  await page.locator('#ui .palette .dab').nth(1).tap();
  await atRest(page);
  expect(await state()).toEqual({ filter: 'miniature', mode: 'work', painted: true });
});

test('a finger that rests on a colour shows it alone, and the next ones as it slides over them', async ({ page }) => {
  await open(page, './work/tiger-hunt/');
  const finger = await fingerOn(page);
  const shown = (): Promise<string | null> => page.evaluate(() => window.deck!.state().onlyHex);
  const before = await title(page);
  const [first, third] = [await middleOf(page, '#ui .palette .dab'), await middleOf(page, '#ui .palette .dab:nth-of-type(3)')];
  await finger.down(first);
  await expect.poll(shown).not.toBeNull();
  const one = await shown();
  await finger.slide(third.x - first.x, third.y - first.y);
  await expect.poll(shown).not.toBe(one);
  expect(await shown()).not.toBeNull();
  await finger.up();
  await expect.poll(shown).toBeNull();
  // it only looked: no page was painted and no painting was turned
  expect(await page.evaluate(() => window.deck!.state().tint)).toBeNull();
  expect(await title(page)).toBe(before);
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

  test('the words make room for a painting that passes over them, and are whole again at rest', async ({ page }) => {
    await open(page, './work/tiger-hunt/');
    const hole = (): Promise<string> => page.locator('#ui').evaluate((ui) => ui.style.clipPath);
    expect(await hole()).toBe('');
    const finger = await fingerOn(page);
    await finger.down(await middle(page));
    await finger.slide(0, 110);
    await expect.poll(hole).toContain('evenodd');
    await finger.slide(0, 4);
    await finger.up();
    await atRest(page);
    expect(await hole()).toBe('');
  });
});

test('nothing sticks out of the window, so the page cannot be pushed sideways', async ({ page }) => {
  for (const address of ['./', './about/', './?plain']) {
    await page.goto(address);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
  }
});
