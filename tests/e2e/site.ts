import { expect, type Page } from '@playwright/test';

interface DeckHandle {
  readonly state: () => {
    readonly mode: string;
    readonly filter: string;
    readonly lifeSize: boolean;
    /** The colour of the palette that is shown alone. */
    readonly onlyHex: string | null;
    readonly tint: { readonly colours: { readonly page: string } } | null;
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

/**
 * How far the canvas is from the colour of the page, in steps of 255, near the left edge where only the page is. Paper is
 * rough, so many of its dots are counted together.
 */
export const offPage = async (page: Page): Promise<number> => {
  const side = 64;
  const picture = await page.screenshot({ clip: { x: 2, y: 2, width: side, height: side }, type: 'png' });
  return page.evaluate(async ([data, size]) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const pen = Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d')!;
    pen.drawImage(bitmap, 0, 0, size, size);
    const dots = pen.getImageData(0, 0, size, size).data;
    const wanted = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number);
    const seen = [0, 1, 2].map((part) => dots.reduce((sum, value, i) => (i % 4 === part ? sum + value : sum), 0) / (size * size));
    return Math.max(...seen.map((value, i) => Math.abs(value - wanted[i]!)));
  }, [picture.toString('base64'), side] as const);
};

/** Farther off than this, the page has another colour. */
export const ROUGH = 9;

/** One click of a mouse wheel over the page. */
export const notch = async (page: Page, by = 1): Promise<void> => {
  await page.mouse.move(12, 200);
  await page.mouse.wheel(0, 120 * by);
  await atRest(page);
};

interface Spot {
  readonly x: number;
  readonly y: number;
}

/** One finger on the glass. Its ways are given from the place where it came down. */
export interface Finger {
  readonly down: (spot: Spot) => Promise<void>;
  readonly slide: (dx: number, dy: number, steps?: number) => Promise<void>;
  readonly up: () => Promise<void>;
}

export const fingerOn = async (page: Page): Promise<Finger> => {
  const touch = await page.context().newCDPSession(page);
  let [start, at]: readonly Spot[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const say = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: readonly Spot[]): Promise<unknown> =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: [...touchPoints] });
  return {
    down: async (spot) => {
      start = at = spot;
      await say('touchStart', [spot]);
    },
    slide: async (dx, dy, steps = 9) => {
      const from = at!;
      const goal = { x: start!.x + dx, y: start!.y + dy };
      for (let i = 1; i <= steps; i++) {
        at = { x: from.x + ((goal.x - from.x) * i) / steps, y: from.y + ((goal.y - from.y) * i) / steps };
        await say('touchMove', [at]);
      }
    },
    up: async () => {
      await say('touchEnd', []);
    },
  };
};

/** The middle of something that stands on the page. */
export const middleOf = (page: Page, css: string): Promise<Spot> =>
  page.locator(css).first().evaluate((node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });

/** The middle of the painting in front, in the window. */
export const middle = (page: Page): Promise<Spot> => middleOf(page, '#ui .ring');
