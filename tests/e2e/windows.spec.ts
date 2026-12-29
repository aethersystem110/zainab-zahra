import { expect, test, type Page } from '@playwright/test';
import { frameOf, wordsFrom } from '../../src/core/layout.ts';
import { atRest, nameIn, open } from './site.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(({ isMobile }) => isMobile, 'The window of a phone keeps its size.');

/** Laptops, half a screen, a tablet and phones, upright and on their side. */
const WINDOWS = [
  [1512, 900], [1366, 768], [1024, 640], [960, 950], [768, 1024], [390, 844], [320, 568], [277, 500], [480, 480], [844, 390],
  [568, 320], [667, 375], [1920, 270],
] as const;

/** Which words lie on other words, on her name or on the painting, or stick out of the window. */
const collisions = async (page: Page): Promise<readonly string[]> => {
  const names = [await nameIn(page, 'latin'), await nameIn(page, 'urdu')];
  return page.evaluate((written) => {
    const { mode } = document.documentElement.dataset;
    const boxes = (selector: string): readonly DOMRect[] =>
      [...document.querySelectorAll<HTMLElement>(`#ui ${selector}`)]
        .filter((node) => getComputedStyle(node).visibility === 'visible')
        .flatMap((node) => {
          // the lines of a text, which are often shorter than the box they stand in
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        });
    const whole = (selector: string): readonly DOMRect[] =>
      [...document.querySelectorAll(`#ui ${selector}`)].map((node) => node.getBoundingClientRect());
    // in a very low window there is no room for them
    const dabs = document.querySelector('#ui .palette[data-off]') ? [] : whole('.dab');
    const parts: Readonly<Record<string, readonly DOMRect[]>> = {
      'her name': written.map(({ x, y, w, h }) => new DOMRect(x, y, w, h)),
      caption: boxes('.caption :is(h2, p:not(.sr))'),
      ...(mode === 'work'
        ? { tools: whole('.tools button'), colours: dabs, close: whole('.close'), painting: whole('.ring') }
        : { menu: whole('.menu :is(a, button)'), painting: whole(mode === 'about' ? '.about-back' : '.ring') }),
    };
    const shared = (a: DOMRect, b: DOMRect): number =>
      Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const outside = (r: DOMRect): boolean => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
    const names = Object.keys(parts);
    return [
      ...names.filter((name) => parts[name]!.some(outside)).map((name) => `${name} outside the window`),
      ...names.flatMap((one, i) =>
        names.slice(i + 1)
          .filter((other) => parts[one]!.some((a) => parts[other]!.some((b) => shared(a, b) > 1.5)))
          .map((other) => `${one} on ${other}`)),
    ];
  }, names);
};

/** Below the deck of a stacked window the layout keeps a place for the words. In a wide one they grow upwards freely. */
const placeForWords = (width: number, height: number): number => {
  const frame = frameOf(width, height);
  return frame.stacked ? wordsFrom(frame) : 0;
};

const inEveryWindow = async (page: Page, view: 'opened' | 'deck' | 'about'): Promise<readonly string[]> => {
  const found: string[] = [];
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await atRest(page, 90);
    const title = await page.locator('#ui .caption h2').boundingBox();
    const over = view === 'deck' ? placeForWords(width, height) - title!.y : 0;
    const problems = [...(await collisions(page)), ...(over > 1 ? [`title ${Math.round(over)} px too high`] : [])];
    found.push(...problems.map((what) => `${view} at ${width} x ${height}: ${what}`));
  }
  return found;
};

for (const longest of ['title', 'detailOf'] as const) {
  test(`the painting with the longest ${longest} leaves all words readable in every window`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    const slug = await page.evaluate((field) => {
      const works = window.deck!.state().works as readonly { slug: string; title: string; detailOf?: string }[];
      return [...works].sort((a, b) => (b[field]?.length ?? 0) - (a[field]?.length ?? 0))[0]!.slug;
    }, longest);
    await open(page, `./work/${slug}/`);
    expect(await inEveryWindow(page, 'opened')).toEqual([]);
    await page.keyboard.press('Escape');
    expect(await inEveryWindow(page, 'deck')).toEqual([]);
  });
}

test('size and material of a painting stand beside it at the deck in every window, as she wrote them', async ({ page }) => {
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await open(page);
    await expect(page.locator('#ui .hers'), `${width} x ${height}`).toHaveText(/^8\.5”\sx\s6\.5”, gouache and watercolour on wasli$/);
    await expect(page.locator('#ui .hers'), `${width} x ${height}`).toBeVisible();
  }
});

/** The text size of the browser, which is 16 pixels until someone changes it. */
const readLarger = async (page: Page, percent: number): Promise<void> => {
  await page.addStyleTag({ content: `html { font-size: ${0.16 * percent}px; }` });
  await atRest(page);
};

for (const percent of [130, 150]) {
  test(`text at ${percent} % leaves the paintings free, in the windows that have room for both`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const seen: number[] = [];
    for (const path of ['./', './about/', './work/as-above-so-below/', './work/cottonmouth/', './work/guile/']) {
      await open(page, path);
      await readLarger(page, percent);
      for (const [width, height] of WINDOWS) {
        await page.setViewportSize({ width, height });
        await atRest(page, 90);
        if (await page.locator('#stage').isHidden()) continue;
        seen.push(width);
        expect(await collisions(page), `${path} at ${width} x ${height}`).toEqual([]);
      }
    }
    // the usual sizes of laptops, tablets and phones are among them
    expect(seen).toEqual(expect.arrayContaining([1512, 1366, 960, 768, 390]));
  });
}

test('text at twice its size gets the plain page on a phone, with the same painting', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, './work/as-above-so-below/');
  await page.addStyleTag({ content: 'html { font-size: 32px; }' });
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('.work[data-slug="as-above-so-below"] .label')).toBeVisible();
  await page.addStyleTag({ content: 'html { font-size: 16px !important; }' });
  await expect(page.locator('#stage')).toBeVisible();
});

test('the text about her leaves the menu free in every window', async ({ page }) => {
  await open(page, './about/');
  expect(await inEveryWindow(page, 'about')).toEqual([]);
});

test('the painted page is never empty while its window changes size', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
    const gl = canvas.getContext('webgl2')!;
    const seen: string[] = [];
    // called after the page's own observer, and before the browser shows this frame
    new ResizeObserver(() => {
      const pixel = new Uint8Array(4);
      gl.readPixels(4, 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      seen.push(pixel.slice(0, 3).join());
    }).observe(canvas);
    Object.assign(window, { seen });
  });
  for (let width = 1300; width > 900; width -= 40) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  // the first report only says how large the canvas is; nothing has changed then
  const [, ...seen] = await page.evaluate(() => (window as unknown as { seen: readonly string[] }).seen);
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.filter((colour) => colour === '0,0,0')).toEqual([]);
});

test('the painted page is as sharp as the screen its window is moved to', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 460 });
  await open(page);
  const sharpness = (): Promise<number> =>
    page.locator('#stage').evaluate((canvas) => (canvas as HTMLCanvasElement).width / canvas.clientWidth);
  expect(await sharpness()).toBeCloseTo(1, 1);
  const screen = await page.context().newCDPSession(page);
  // an emulated screen tells the page about itself only together with another size
  await screen.send('Emulation.setDeviceMetricsOverride', { width: 701, height: 460, deviceScaleFactor: 2, mobile: false });
  await expect.poll(sharpness).toBeCloseTo(2, 1);
});

test('a very small window shows the plain page, which scrolls, until there is room again', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 250 });
  await page.goto('./');
  await expect(page.locator('#stage')).toBeHidden();
  await page.mouse.move(100, 100);
  await page.mouse.wheel(0, 500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await page.setViewportSize({ width: 900, height: 700 });
  await atRest(page);
  await expect(page.locator('#stage')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 250 });
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('.work').first()).toBeVisible();
});
