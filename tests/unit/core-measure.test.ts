import { describe, expect, it } from 'vitest';
import {
  BANK_CARD, bankCardOutline, guessPixelsPerMm, lifeSizeRect, scaleBar, validCalibration,
} from '../../src/core/measure.ts';
import { frameOf, type Frame } from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { failing, FRAMES, freeIn, liesIn, NOTCHED, overlap, windowOf } from './core.fixture.ts';

/** Millimetres, from a small leaf to a wall painting. */
const SHEETS = [[43, 59], [101, 129], [181, 243], [320, 285], [900, 1400]].map(([width, height]) => ({ width: width!, height: height! }));

describe('the scale bar', () => {
  it('is a round length that fits, and more than a third of the longest that would', () => {
    for (let ppm = 0.3; ppm < 1400; ppm *= 1.03) {
      const bar = scaleBar(ppm);
      expect(bar.px).toBeCloseTo(bar.mm * ppm, 9);
      expect(bar.px).toBeLessThanOrEqual(150);
      if (bar.mm < 500) expect(bar.px).toBeGreaterThan(150 / 2.6);
    }
  });

  it('names its length in plain units', () => {
    const labels = [900, 300, 100, 14, 7, 1, 0.3].map((ppm) => scaleBar(ppm).label);
    expect(labels).toEqual(['0.1 mm', '0.5 mm', '1 mm', '1 cm', '2 cm', '10 cm', '50 cm']);
  });
});

describe('a measured screen', () => {
  it('is believed only when the number is possible', () => {
    expect([validCalibration('4.25'), validCalibration('1.5'), validCalibration('20')]).toEqual([4.25, 1.5, 20]);
    for (const wrong of [null, undefined, '', 'NaN', 'Infinity', '-4', '0', '1.49', '20.1', 4.25, {}, []]) {
      expect(validCalibration(wrong)).toBeNull();
    }
  });

  it('is guessed within the possible range before that', () => {
    for (const { vw, vh } of FRAMES) {
      for (const coarse of [true, false]) expect(validCalibration(String(guessPixelsPerMm(coarse, vw, vh)))).not.toBeNull();
    }
  });

  it('is guessed the same for a phone or tablet whichever way it is held', () => {
    for (const [short, long] of [[320, 568], [390, 844], [430, 932], [768, 1024], [1024, 1366]] as const) {
      expect(guessPixelsPerMm(true, short, long)).toBe(guessPixelsPerMm(true, long, short));
    }
    expect(guessPixelsPerMm(true, 390, 844)).toBeGreaterThan(guessPixelsPerMm(true, 820, 1180));
    expect(guessPixelsPerMm(true, 820, 1180)).toBeGreaterThan(guessPixelsPerMm(false, 390, 844));
  });
});

describe('the real size', () => {
  it('is the real size, on every window', () => {
    for (const f of FRAMES) {
      for (const sheet of SHEETS) {
        const r = lifeSizeRect(sheet, 4.25, f);
        expect([r.w / 4.25, r.h / 4.25]).toEqual([expect.closeTo(sheet.width, 9), expect.closeTo(sheet.height, 9)]);
        expect(r.y * 2 + r.h).toBeCloseTo(f.vh, 6);
      }
    }
  });

  it('keeps a picture that fits inside the window', () => {
    expect(failing(FRAMES, (f) => SHEETS.every((sheet) => {
      const r = lifeSizeRect(sheet, guessPixelsPerMm(f.stacked, f.vw, f.vh), f);
      return r.w > f.vw || r.h > f.vh || liesIn(r, windowOf(f));
    }))).toEqual([]);
  });
});

describe('the bank card', () => {
  const EVERY = [...FRAMES, ...NOTCHED];
  /** The words and buttons of the opened view: Close above; dabs, facts and buttons below. */
  const [ABOVE, BELOW] = [56, 112];

  interface Laid {
    readonly ppm: number;
    readonly picture: Rect;
    readonly card: ReturnType<typeof bankCardOutline>;
  }

  const laid = (f: Frame, sheet: (typeof SHEETS)[number], coarse = f.stacked || f.low): Laid => {
    const ppm = guessPixelsPerMm(coarse, f.vw, f.vh);
    const picture = lifeSizeRect(sheet, ppm, f);
    return { ppm, picture, card: bankCardOutline(picture, ppm, f) };
  };
  const always = (frames: readonly Frame[], holds: (all: Laid, f: Frame) => boolean): readonly string[] =>
    failing(frames, (f) => SHEETS.every((sheet) => [true, false].every((coarse) => holds(laid(f, sheet, coarse), f))));

  it('is as large as a real card, or as its short side', () => {
    expect(always(EVERY, ({ ppm, card }) =>
      Math.abs(card.rect.w / ppm - card.mm) < 1e-9 && card.mm === (card.short ? BANK_CARD.h : BANK_CARD.w) &&
      (card.short || Math.abs(card.rect.h / ppm - BANK_CARD.h) < 1e-9))).toEqual([]);
  });

  it('lies inside every window that is as wide as the short side of a card', () => {
    const wideEnough = EVERY.filter((f) => f.vw >= 6.05 * BANK_CARD.h);
    expect(always(wideEnough, ({ card }, f) => liesIn(card.rect, windowOf(f)))).toEqual([]);
  });

  it('is whole only where it leaves the painting and every button alone', () => {
    expect(always(EVERY, ({ picture, card }, f) => card.short || (
      !overlap(picture, card.rect) && card.rect.y >= f.safe.top + ABOVE - 0.001 &&
      card.rect.y + card.rect.h <= f.vh - f.safe.bottom - BELOW + 0.001 && liesIn(card.rect, freeIn(f))
    ))).toEqual([]);
  });

  it('shows its short side clear of the buttons: above them, or in the corner where the words stood', () => {
    expect(always(EVERY.filter((f) => f.vw >= 640 || f.stacked), ({ card }, f) => {
      if (!card.short) return true;
      const buttons = f.stacked
        ? { x: 0, y: f.vh - f.safe.bottom - 48, w: f.vw, h: 48 }
        : { x: f.vw - f.safe.right - 190, y: f.vh - f.safe.bottom - 80, w: 190, h: 80 };
      return !overlap(card.rect, buttons) && card.rect.y >= f.safe.top + ABOVE;
    })).toEqual([]);
  });

  it('lies beside a small painting, and above a wider one, whole or in part', () => {
    const tablet = frameOf(820, 1180);
    const [narrow, wide, high] = [[43, 59], [110, 60], [101, 129]].map(([width, height]) =>
      laid(tablet, { width: width!, height: height! }, true)) as [Laid, Laid, Laid];
    expect(narrow.card.short).toBe(false);
    expect(narrow.card.rect.x).toBeGreaterThan(narrow.picture.x + narrow.picture.w);
    expect([wide.card.short, high.card.short]).toEqual([false, true]);
    for (const { card, picture } of [wide, high]) expect(card.rect.y + card.rect.h).toBeLessThan(picture.y);
  });
});
