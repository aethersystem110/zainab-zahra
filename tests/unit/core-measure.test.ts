import { describe, expect, it } from 'vitest';
import {
  BANK_CARD, bankCardOutline, guessPixelsPerMm, lifeSizeRect, scaleBar, validCalibration,
} from '../../src/core/measure.ts';
import { failing, FRAMES, liesIn, nameOf, overlap, windowOf } from './core.fixture.ts';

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
    for (const { vw } of FRAMES) {
      for (const coarse of [true, false]) expect(validCalibration(String(guessPixelsPerMm(coarse, vw)))).not.toBeNull();
    }
  });
});

describe('the real size', () => {
  it('is the real size, on every window', () => {
    for (const f of FRAMES) {
      for (const sheet of SHEETS) {
        const r = lifeSizeRect(sheet, 4.25, f.vw, f.vh);
        expect([r.w / 4.25, r.h / 4.25]).toEqual([expect.closeTo(sheet.width, 9), expect.closeTo(sheet.height, 9)]);
        expect(r.y * 2 + r.h).toBeCloseTo(f.vh, 6);
      }
    }
  });

  it('keeps a picture that fits inside the window', () => {
    expect(failing(FRAMES, (f) => SHEETS.every((sheet) => {
      const r = lifeSizeRect(sheet, guessPixelsPerMm(f.stacked, f.vw), f.vw, f.vh);
      return r.w > f.vw || r.h > f.vh || liesIn(r, windowOf(f));
    }))).toEqual([]);
  });
});

describe('the bank card', () => {
  const cardFor = (f: (typeof FRAMES)[number], sheet: (typeof SHEETS)[number]) => {
    const ppm = guessPixelsPerMm(f.stacked, f.vw);
    const picture = lifeSizeRect(sheet, ppm, f.vw, f.vh);
    return { ppm, picture, card: bankCardOutline(picture, ppm, f.vw, f.vh) };
  };

  it('is as large as a real card, or as its short side on a phone', () => {
    for (const f of FRAMES) {
      const { ppm, card } = cardFor(f, SHEETS[0]!);
      expect(card.rect.w / ppm).toBeCloseTo(card.mm, 9);
      expect(card.mm).toBe(card.short ? BANK_CARD.h : BANK_CARD.w);
    }
  });

  it('lies inside every window that is as wide as the short side of a card', () => {
    const wideEnough = FRAMES.filter((f) => f.vw >= BANK_CARD.h * guessPixelsPerMm(f.stacked, f.vw));
    expect(failing(wideEnough, (f) => SHEETS.every((s) => liesIn(cardFor(f, s).card.rect, windowOf(f))))).toEqual([]);
  });

  it('lies beside the picture whenever the picture has moved aside for it', () => {
    for (const f of FRAMES) {
      for (const sheet of SHEETS) {
        const { picture, card } = cardFor(f, sheet);
        const moved = Math.abs(picture.x * 2 + picture.w - f.vw) > 1;
        if (moved) expect(overlap(picture, card.rect), nameOf(f)).toBe(false);
      }
    }
  });
});
