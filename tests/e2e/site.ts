import { expect, type Page } from '@playwright/test';

interface DeckHandle {
  readonly state: () => {
    readonly mode: string;
    readonly intro: { readonly brush: number };
    readonly open: { readonly x: number };
    readonly deck: { readonly pos: { readonly x: number } };
    readonly works: readonly { readonly slug: string; readonly title: string; readonly colours: { readonly page: string } }[];
  };
  readonly frames: () => number;
}

declare global {
  interface Window {
    readonly deck?: DeckHandle;
  }
}

/** Waits until nothing moves any more: no picture has been drawn for this long. */
export const atRest = async (page: Page, still = 350): Promise<void> => {
  await page.waitForFunction(() => window.deck !== undefined && window.deck.state().intro.brush >= 1);
  let before = -1;
  await expect
    .poll(async () => {
      const now = await page.evaluate(() => window.deck!.frames());
      const same = now === before;
      before = now;
      return same;
    }, { intervals: [still], timeout: 25_000 })
    .toBe(true);
};

export const open = async (page: Page, address = './'): Promise<void> => {
  await page.goto(address);
  await atRest(page);
};

/** The title that stands beside the painting in front. */
export const title = (page: Page): Promise<string | null> => page.locator('#ui .caption h2').textContent();

export const pageColour = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

/** The colour the canvas shows in the top left corner, where only the page is. */
export const paintedColour = async (page: Page): Promise<string> => {
  const picture = await page.screenshot({ clip: { x: 2, y: 2, width: 1, height: 1 }, type: 'png' });
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
    pen.drawImage(bitmap, 0, 0);
    const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  }, picture.toString('base64'));
};

/** One click of a mouse wheel over the page. */
export const notch = async (page: Page, by = 1): Promise<void> => {
  await page.mouse.move(12, 200);
  await page.mouse.wheel(0, 120 * by);
  await atRest(page);
};

/** The middle of the painting in front, in the window. */
export const middle = (page: Page): Promise<{ x: number; y: number }> =>
  page.locator('#ui .ring').evaluate((ring) => {
    const { x, y, width, height } = ring.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
