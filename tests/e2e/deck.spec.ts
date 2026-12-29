import { expect, test } from '@playwright/test';
import { atRest, inkIn, middle, nameIn, notch, offPage, open, pageColour, ROUGH, title } from './site.ts';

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
    await page.locator('#ui .home').click();
    await atRest(page);
    expect(page.url()).toBe(home);
    expect(await page.evaluate(() => window.deck!.state().mode)).toBe('deck');
  }
});

test('her name stands still at the upper right, whatever a visitor does with the painting', async ({ page }) => {
  await open(page);
  const { x, y, w, h } = await nameIn(page, 'latin');
  expect(x).toBeGreaterThan(1512 * 0.75);
  expect(y + h).toBeLessThan(100);
  expect(await inkIn(page, { x, y, w, h })).toBeGreaterThan(0.08);
  const look = (): Promise<Buffer> => page.screenshot({ clip: { x: x - 4, y: y - 4, width: w + 8, height: h + 8 }, type: 'png' });
  const before = await look();
  const same = async (what: string): Promise<void> => expect((await look()).equals(before), what).toBe(true);
  const at = await middle(page);
  await page.mouse.move(at.x - 80, at.y - 60);
  await atRest(page);
  await same('the pointer looks at the painting');
  await page.mouse.click(at.x, at.y);
  await atRest(page);
  expect(await page.evaluate(() => window.deck!.state().mode)).toBe('work');
  await same('the painting is opened');
  await page.keyboard.press('Escape');
  await atRest(page);
  await page.locator('#ui .menu a').click();
  await atRest(page);
  await same('the text about her is opened');
  await page.keyboard.press('Escape');
  await atRest(page);
  await notch(page, 2);
  await notch(page, -2);
  await same('two paintings have passed and come back');
});

test('her name changes from English to Urdu and back where it stands', async ({ page }) => {
  await open(page);
  const [latin, urdu] = [await nameIn(page, 'latin'), await nameIn(page, 'urdu')];
  // the Latin begins farther to the left, and the Urdu reaches higher
  const onlyLatin = { ...latin, w: urdu.x - latin.x - 4 };
  const onlyUrdu = { ...urdu, h: latin.y - urdu.y - 2 };
  const seen = async (): Promise<readonly boolean[]> => [(await inkIn(page, onlyLatin)) > 0.05, (await inkIn(page, onlyUrdu)) > 0.02];
  expect(await seen()).toEqual([true, false]);
  await notch(page);
  expect(await seen()).toEqual([false, true]);
  await notch(page);
  expect(await seen()).toEqual([true, false]);
  expect(Math.abs(latin.x + latin.w - urdu.x - urdu.w)).toBeLessThan(1);
  expect(Math.abs(latin.y + latin.h / 2 - urdu.y - urdu.h / 2)).toBeLessThan(1);
});

test('the button that closes a painting is on the other side, in line with her name', async ({ page }) => {
  await open(page, './work/reverb/');
  const close = (await page.getByRole('button', { name: 'Close' }).boundingBox())!;
  const name = await nameIn(page, 'urdu');
  expect(close.x + close.width).toBeLessThan(200);
  expect(Math.abs(close.y + close.height / 2 - name.y - name.h / 2)).toBeLessThan(2);
});

test('the title of a painting further back stands beside the pile, away from her name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  const { x, y, width } = (await page.locator('#ui .ring').boundingBox())!;
  for (const above of [8, 22, 36]) {
    await page.mouse.move(x + width / 2, y - above);
    await expect(page.locator('#ui .peek')).toHaveAttribute('data-on', '');
    await atRest(page);
    const peek = (await page.locator('#ui .peek').boundingBox())!;
    expect(peek.x).toBeGreaterThan(0);
    expect(peek.x + peek.width).toBeLessThan(x + 60);
  }
});

test('the title of a painting further back is not shown where it would lie on the pile', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 900 });
  await open(page);
  const { x, y, width } = (await page.locator('#ui .ring').boundingBox())!;
  await page.mouse.move(x + width / 2, y - 10);
  await atRest(page);
  expect(await page.evaluate(() => (window.deck!.state() as unknown as { lifts: Map<number, number> }).lifts.size)).toBe(1);
  await expect(page.locator('#ui .peek')).not.toHaveAttribute('data-on');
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
