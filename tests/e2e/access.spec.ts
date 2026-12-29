import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { atRest, notch, open, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const problems = async (page: Parameters<typeof atRest>[0]): Promise<readonly string[]> => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} ${n.failureSummary}`));
};

test('the deck, an opened painting and the text about her have no known barriers', async ({ page }) => {
  await open(page);
  expect(await problems(page)).toEqual([]);
  await page.locator('#ui .caption h2 a').click();
  await atRest(page);
  expect(await problems(page)).toEqual([]);
  await open(page, './about/');
  expect(await problems(page)).toEqual([]);
});

test('the words can be read on the page of every painting', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The colours are the same everywhere.');
  await open(page);
  const count = await page.evaluate(() => window.deck!.state().works.length);
  for (let i = 0; i < count; i++) {
    expect(await problems(page), `painting ${i + 1}`).toEqual([]);
    await notch(page);
  }
});

test('the plain page works without the painted one and has no known barriers', async ({ page }) => {
  await page.goto('./?plain');
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('.work').first()).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test('on the plain page Tab reaches every painting, also when the painted page was there before', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page);
  const awake = (): Promise<number> =>
    page.locator('.works a').evaluateAll((links) => links.filter((link) => (link as HTMLElement).tabIndex >= 0).length);
  expect(await awake()).toBe(1);
  await page.setViewportSize({ width: 320, height: 250 });
  await expect(page.locator('#stage')).toBeHidden();
  const reached = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const slug = await page.evaluate(() => document.activeElement?.closest<HTMLElement>('.work')?.dataset['slug']);
    if (slug) reached.add(slug);
  }
  expect(reached.size).toBe(await page.locator('.works .work').count());
  await page.setViewportSize({ width: 900, height: 700 });
  await atRest(page);
  expect(await awake()).toBe(1);
});

/** The sheets that would come out of a printer. */
const sheets = async (page: Page): Promise<number> =>
  ((await page.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

test('paper gets a painting to a sheet, and of an opened one only that sheet', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Only a desktop browser can be asked for its sheets.');
  await open(page);
  const works = await page.locator('.works .work').count();
  expect(await sheets(page)).toBe(works + 1);
  await notch(page);
  await page.locator('#ui .caption h2 a').click();
  await atRest(page);
  expect(await sheets(page)).toBe(1);
  // the painted page is there again, with nothing hidden and the focus where it was
  await atRest(page);
  await expect(page.locator('#stage')).toBeVisible();
  expect(await page.locator('.works .work:not([hidden])').count()).toBe(works);
  const before = await title(page);
  await page.keyboard.press('ArrowRight');
  await atRest(page);
  expect(await title(page)).not.toBe(before);
  await open(page, './about/');
  expect(await sheets(page)).toBe(1);
});

test('her own letters are there before somebody prints, although only the plain page uses them', async ({ page }) => {
  await open(page);
  await expect.poll(() => page.evaluate(() => document.fonts.check("20px 'Zainab Name'"))).toBe(true);
});

test('a wrong address says so and leads back', async ({ page }) => {
  const answer = await page.goto('./work/nothing-like-this/');
  expect(answer?.status()).toBe(404);
  await page.getByRole('link', { name: 'Go to the paintings' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-route', 'deck');
});

test('in the list under the painted page, only the paintings open in place', async ({ page }) => {
  await open(page);
  const staysHere = (selector: string): Promise<boolean> =>
    page.evaluate((target) => {
      let taken = false;
      addEventListener('click', (e) => {
        taken = e.defaultPrevented;
        e.preventDefault();
      }, { once: true });
      document.querySelector<HTMLElement>(target)!.click();
      return taken;
    }, selector);
  // none of the words has a link of its own now, so one is put there, as a museum painting would have it
  await page.evaluate(() => document.querySelector('.works .facts')!.insertAdjacentHTML('beforeend', ' <a href="https://example.org/">A museum</a>'));
  expect(await staysHere('.works .facts a')).toBe(false);
  expect(await staysHere('.works a.picture')).toBe(true);
});
