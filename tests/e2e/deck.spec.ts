import { expect, test } from '@playwright/test';
import { atRest, middle, notch, offPage, open, pageColour, ROUGH, title } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => isMobile, 'These tests need a mouse and a keyboard.');

test('one click of the wheel turns one folio, and the page takes its colour', async ({ page }) => {
  await open(page);
  const works = await page.evaluate(() => window.deck!.state().works.map((w) => w.title));
  expect(await title(page)).toBe(works[0]);
  const first = await pageColour(page);
  await notch(page);
  expect(await title(page)).toBe(works[1]);
  expect(await pageColour(page)).not.toBe(first);
  expect(await offPage(page)).toBeLessThan(ROUGH);
  await notch(page, -1);
  expect(await title(page)).toBe(works[0]);
  expect(await pageColour(page)).toBe(first);
});

test('the deck has no end in either direction', async ({ page }) => {
  await open(page);
  const works = await page.evaluate(() => window.deck!.state().works.map((w) => w.title));
  await notch(page, -1);
  expect(await title(page)).toBe(works.at(-1));
});

test('a click opens the painting, Escape brings the deck back, and the address follows', async ({ page }) => {
  await open(page);
  const home = page.url();
  const { x, y } = await middle(page);
  await page.mouse.click(x, y);
  await atRest(page);
  const slug = await page.evaluate(() => window.deck!.state().works[0]!.slug);
  expect(page.url()).toBe(`${home}work/${slug}/`);
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await page.keyboard.press('Escape');
  await atRest(page);
  expect(page.url()).toBe(home);
  await expect(page.getByRole('button', { name: 'Close' })).toBeHidden();
});

test('Back and Forward go through what was opened', async ({ page }) => {
  await open(page);
  const home = page.url();
  await page.locator('#ui .caption h2 a').click();
  await atRest(page);
  const opened = page.url();
  await page.goBack();
  await atRest(page);
  expect(page.url()).toBe(home);
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('deck');
  await page.goForward();
  await atRest(page);
  expect(page.url()).toBe(opened);
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('work');
});

test('a colour of the painting becomes the page, and gives it back', async ({ page }) => {
  await open(page);
  await page.locator('#ui .caption h2 a').click();
  await atRest(page);
  const own = await pageColour(page);
  const dab = page.locator('#ui .dab').first();
  await dab.click();
  await atRest(page);
  await expect(dab).toHaveAttribute('aria-pressed', 'true');
  expect(await pageColour(page)).not.toBe(own);
  expect(await offPage(page)).toBeLessThan(ROUGH);
  await dab.click();
  await atRest(page);
  expect(await pageColour(page)).toBe(own);
  await dab.focus();
  await page.keyboard.press('Enter');
  await atRest(page);
  await expect(dab).toHaveAttribute('aria-pressed', 'true');
});

test('her name leads from a painting and from the text about her back to the deck', async ({ page }) => {
  await open(page);
  const home = page.url();
  for (const way of ['#ui .caption h2 a', '#ui .menu a']) {
    await page.locator(way).first().click();
    await atRest(page);
    expect(page.url()).not.toBe(home);
    // hers in the corner, or the plain way back where her large name stays in its place
    const name = page.locator('#ui .home');
    if (await name.isVisible()) await name.click();
    else await page.keyboard.press('Escape');
    await atRest(page);
    expect(page.url()).toBe(home);
    expect(await page.evaluate(() => window.deck!.state().mode)).toBe('deck');
  }
});

test('the page about her is as high as its text', async ({ page }) => {
  await open(page, './about/');
  const [back, text] = await page.evaluate(() => {
    const box = document.querySelector('#ui .about-back')!;
    return [box.getBoundingClientRect().bottom, box.lastElementChild!.getBoundingClientRect().bottom] as const;
  });
  expect(back - text).toBeGreaterThan(12);
  expect(back - text).toBeLessThan(60);
});

test('the wheel brings an opened painting closer and pushes it away again', async ({ page }) => {
  await open(page);
  await page.locator('#ui .caption h2 a').click();
  await atRest(page);
  const { x, y } = await middle(page);
  await page.mouse.move(x, y);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -120);
  await atRest(page);
  await expect(page.locator('html')).toHaveAttribute('data-crowded', '');
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 120);
  await atRest(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-crowded', '');
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('work');
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
  await atRest(page);
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('deck');
});

test('a filter leaves only that kind in the deck', async ({ page }) => {
  await open(page);
  test.skip(await page.getByRole('button', { name: 'Abstract' }).count() === 0, 'Nobody has said yet which paintings are abstracts.');
  await page.getByRole('button', { name: 'Abstract' }).click();
  await atRest(page);
  await notch(page);
  const kinds = await page.evaluate(() => {
    const text = document.querySelector('#ui .caption h2')!.textContent;
    const works = window.deck!.state().works as readonly { title: string; kind?: string }[];
    return works.find((w) => w.title === text)?.kind;
  });
  expect(kinds).toBe('abstract');
});

test('the keyboard reaches every painting', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('#ui .ring')).toBeVisible();
  const before = await title(page);
  await page.keyboard.press('ArrowDown');
  await atRest(page);
  expect(await title(page)).not.toBe(before);
  await page.keyboard.press('Enter');
  await atRest(page);
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await atRest(page);
  await expect(page.locator('#ui .ring')).toBeVisible();
});

test('Enter opens the painting again right after Escape has closed it', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter');
  await atRest(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await atRest(page);
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('work');
});
