import { expect, test, type Page } from '@playwright/test';
import { atRest, notch, open, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => isMobile, 'Phones have no keyboard to walk the page with.');

const press = async (page: Page, ...keys: readonly string[]): Promise<void> => {
  for (const key of keys) {
    await page.keyboard.press(key);
    await atRest(page);
  }
};

/** Walks on with Tab until the keyboard is on something that fits. */
const tabTo = async (page: Page, css: string): Promise<void> => {
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((target) => document.activeElement?.matches(target), css)) return;
  }
  throw new Error(`Tab does not reach ${css}.`);
};

test('a painting that was opened from the list and left again stays in front, with the keyboard on it', async ({ page }) => {
  await open(page);
  await tabTo(page, '.works a.picture');
  await press(page, 'Enter', 'ArrowRight', 'ArrowRight', 'ArrowRight');
  const seen = await title(page);
  await press(page, 'Escape');
  expect(await title(page)).toBe(seen);
  const slug = await page.evaluate(() => document.activeElement?.closest<HTMLElement>('.works .work')?.dataset['slug']);
  expect(slug).toBe(await page.evaluate(() => window.deck!.state().works[3]!.slug));
  await expect(page.locator('#ui .ring')).toBeVisible();
});

test('a shared link to a painting starts at that painting, and leaves it for the same one in the deck', async ({ page }) => {
  await open(page, './work/reverb/');
  // the list under the page would come first, with paintings that cannot be seen
  await expect(page.locator('#main')).toHaveJSProperty('inert', true);
  // from left to right: Close, then her name
  await press(page, 'Tab');
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await press(page, 'Tab');
  await expect(page.locator('#ui .home')).toBeFocused();
  await page.getByRole('button', { name: 'Next' }).focus();
  await press(page, 'Enter', 'Escape');
  const slug = await page.evaluate(() => document.activeElement?.closest<HTMLElement>('.works .work')?.dataset['slug']);
  expect(slug).toBe(await page.evaluate(() => window.deck!.state().works[2]!.slug));
  await expect(page.locator('#ui .ring')).toBeVisible();
});

test('whoever only turns, opens and closes with keys sees no outline around the painting', async ({ page }) => {
  await open(page, './work/reverb/');
  await press(page, 'ArrowRight', 'Escape');
  await expect(page.locator('#ui .ring')).toBeHidden();
  await press(page, 'Enter', 'Escape');
  await expect(page.locator('#ui .ring')).toBeHidden();
});

test('the keyboard goes from Close to the title, and through everything else before it leaves the page', async ({ page }) => {
  await open(page);
  await tabTo(page, '#ui .caption h2 a');
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#ui .home')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#ui .caption h2 a')).toBeFocused();
  await tabTo(page, '#ui .dab');
  await tabTo(page, '#ui .tools button');
});

test('the keyboard keeps its place when the words there are written anew', async ({ page }) => {
  await open(page);
  const heading = page.locator('#ui .caption-text:not(.under) h2 a');
  await tabTo(page, '#ui .caption h2 a');
  await press(page, 'ArrowRight');
  await expect(heading).toBeFocused();
  await press(page, 'Enter');
  await tabTo(page, '#ui .dab:nth-of-type(3)');
  await press(page, 'ArrowRight');
  await expect(page.locator('#ui .dab').nth(2)).toBeFocused();
  // the new painting is there as a whole, not only in the colour under the keyboard
  expect(await page.evaluate(() => window.deck!.state().onlyHex)).toBeNull();
});

test('the keyboard goes to Close when an enlarged painting covers the place it was at', async ({ page }) => {
  await open(page);
  await press(page, 'Enter');
  await page.getByRole('button', { name: 'Next' }).focus();
  await press(page, '+', '+', '+', '+');
  await page.waitForTimeout(400);
  await expect(page.locator('#ui .tools')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
});

test('the keyboard goes back to Life size when the bank card is put away', async ({ page }) => {
  await open(page);
  await press(page, 'Enter');
  await page.getByRole('button', { name: 'Life size' }).focus();
  await press(page, 'Enter');
  await page.locator('#ui .corner').focus();
  await press(page, 'Escape');
  await expect(page.getByRole('button', { name: 'Life size' })).toBeFocused();
});

test('whoever listens hears the title as she writes it and what can be seen, and size and material once it is opened', async ({ page }) => {
  await open(page);
  await notch(page);
  const live = page.locator('#ui [aria-live]');
  await expect(live).toContainText(/^reverb\. Five yellow rails cross a dark ground/);
  await expect(live).not.toContainText('gouache');
  await press(page, 'Enter');
  await expect(live).toContainText('8.5” x 6.5”, gouache on wasli.');
});

test('someone who enlarges the page until the plain one appears still has the same painting before them', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page);
  await press(page, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter');
  await page.setViewportSize({ width: 378, height: 225 });
  await expect(page.locator('#stage')).toBeHidden();
  const slug = await page.evaluate(() => window.deck!.state().works[3]!.slug);
  await expect(page.locator(`.works .work[data-slug="${slug}"]`)).toBeInViewport();
});

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  for (const slug of ['cottonmouth', 'guile']) {
    test(`the keyboard stays on Life size while ${slug} shrinks again`, async ({ page }) => {
      await open(page, `./work/${slug}/`);
      const lifeSize = page.getByRole('button', { name: 'Life size' });
      await lifeSize.focus();
      for (const on of [true, false, true, false]) {
        await press(page, 'Enter');
        await expect(lifeSize).toBeFocused();
        expect(await page.evaluate(() => window.deck!.state().lifeSize)).toBe(on);
      }
    });
  }
});
