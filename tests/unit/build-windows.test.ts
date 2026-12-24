import { describe, expect, it } from 'vitest';
import { fitInside, halfPixels, letterRect, letterWindow, shownRect } from '../../scripts/lib/windows.ts';

const PAINTING = { width: 2000, height: 3000 };

describe('the shown part', () => {
  it('is the whole painting without a crop', () => {
    expect(shownRect(PAINTING)).toEqual({ left: 0, top: 0, width: 2000, height: 3000 });
  });

  it('turns fractions into whole pixels', () => {
    expect(shownRect({ width: 2856, height: 2271 }, [0.18, 0, 0.78, 1])).toEqual({
      left: 514, top: 0, width: 1714, height: 2271,
    });
  });
});

describe('the size of a picture', () => {
  it('fits the longest side and keeps the proportions', () => {
    expect(fitInside({ width: 2000, height: 3000 }, 1200)).toEqual({ width: 800, height: 1200 });
    expect(fitInside({ width: 3000, height: 2000 }, 1200)).toEqual({ width: 1200, height: 800 });
  });

  it('never enlarges', () => {
    expect(fitInside({ width: 900, height: 700 }, 1200)).toEqual({ width: 900, height: 700 });
  });

  it('never rounds a thin side down to nothing', () => {
    expect(fitInside({ width: 10_000, height: 2 }, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('the letter windows', () => {
  it('covers 3 by 1.5 painting widths divided by the enlargement, around the spot', () => {
    const rect = letterRect(PAINTING, 2000, [0.5, 0.5], 5);
    expect(rect).toEqual({ left: 400, top: 1200, width: 1200, height: 600 });
    expect(letterWindow(PAINTING, 2000, [0.5, 0.5], rect)).toEqual({ u: 0.5, v: 0.5, w: 0.6, h: 0.3 });
  });

  it('measures in shown widths when only a part is shown', () => {
    const rect = letterRect(PAINTING, 1000, [0.5, 0.5], 5);
    expect(rect).toEqual({ left: 700, top: 1350, width: 600, height: 300 });
    expect(letterWindow(PAINTING, 1000, [0.5, 0.5], rect)).toEqual({ u: 0.5, v: 0.5, w: 0.6, h: 0.3 });
  });

  it('moves back inside at an edge without shrinking and says where the spot now is', () => {
    const rect = letterRect(PAINTING, 2000, [0.05, 0.98], 5);
    expect(rect).toEqual({ left: 0, top: 2400, width: 1200, height: 600 });
    const { u, v, w, h } = letterWindow(PAINTING, 2000, [0.05, 0.98], rect);
    expect([w, h]).toEqual([0.6, 0.3]);
    expect(u * rect.width + rect.left).toBeCloseTo(0.05 * PAINTING.width, 1);
    expect(v * rect.height + rect.top).toBeCloseTo(0.98 * PAINTING.height, 1);
  });

  it('is only smaller when the painting itself is', () => {
    const rect = letterRect(PAINTING, 2000, [0.5, 0.5], 2);
    expect(rect).toEqual({ left: 0, top: 750, width: 2000, height: 1500 });
    expect(letterWindow(PAINTING, 2000, [0.5, 0.5], rect)).toEqual({ u: 0.5, v: 0.5, w: 1, h: 0.75 });
  });

  it('stays inside for every spot and enlargement', () => {
    for (const zoom of [2, 3.7, 9, 14])
      for (const x of [0, 0.01, 0.33, 0.99, 1])
        for (const y of [0, 0.5, 1]) {
          const rect = letterRect(PAINTING, 1234, [x, y], zoom);
          expect(rect.left).toBeGreaterThanOrEqual(0);
          expect(rect.top).toBeGreaterThanOrEqual(0);
          expect(rect.left + rect.width).toBeLessThanOrEqual(PAINTING.width);
          expect(rect.top + rect.height).toBeLessThanOrEqual(PAINTING.height);
        }
  });
});

describe('the pixels of a half', () => {
  it('stops at 1100 and has an even height', () => {
    expect(halfPixels({ width: 2000, height: 1000 })).toEqual({ width: 1100, height: 550 });
    expect(halfPixels({ width: 571, height: 286 })).toEqual({ width: 571, height: 286 });
    expect(halfPixels({ width: 571, height: 285 })).toEqual({ width: 571, height: 284 });
  });
});
