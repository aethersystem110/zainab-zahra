import { describe, expect, it } from 'vitest';
import { cardsFor, FINE_FROM, isLargerThanCard } from '../../src/core/cards.ts';
import { frameOf, mountedAt } from '../../src/core/layout.ts';
import { detail, hers } from './pages.fixture.ts';

/** Width, height and real pixels per CSS pixel of screens people have. */
const IN_THE_HAND = [
  [375, 667, 2], [390, 844, 3], [430, 932, 3], [412, 915, 2.625], [384, 824, 3.75], [360, 800, 2], [744, 1133, 2], [820, 1180, 2],
  [800, 1280, 1.5],
] as const;
const ON_A_DESK = [
  [1366, 768, 1], [1440, 900, 1], [1440, 900, 2], [1512, 982, 2], [1536, 864, 1.25], [1920, 1080, 1], [2560, 1440, 1],
] as const;
const ASPECTS = [0.45, 0.75, 1, 1.3, 2.2] as const;

describe('the card for a screen', () => {
  it('has enough pixels for a painting in the deck, whichever way a phone is held', () => {
    const turned = IN_THE_HAND.map(([width, height, ratio]) => [height, width, ratio] as const);
    for (const [width, height, ratio] of [...IN_THE_HAND, ...turned, ...ON_A_DESK]) {
      const longest = Math.min(width, height) * ratio < FINE_FROM ? 1100 : 1500;
      // the pixels of a phone are so small that a third fewer cannot be seen, and elsewhere a fifth fewer hardly can
      const allowed = ratio > 2 ? 1.45 : 1.25;
      const frame = frameOf(width, height);
      for (const aspect of ASPECTS) {
        const { w, h } = mountedAt(frame, aspect);
        expect(Math.max(w, h) * ratio, `${width} x ${height} at ${ratio}, ${aspect}`).toBeLessThan(longest * allowed);
      }
    }
  });

  it('is the small one with its own size on a coarse screen, and nothing else changes', () => {
    const [work] = cardsFor([hers], FINE_FROM - 1);
    expect(work).toEqual({ ...hers, files: { ...hers.files, card: hers.files.small }, cardPixels: hers.smallPixels });
    expect(cardsFor([hers, detail], FINE_FROM)).toEqual([hers, detail]);
  });

  it('may have fewer pixels than the scan where the large card has as many', () => {
    const tiny = { ...detail, cardPixels: [754, 1030], smallPixels: [659, 900], fullPixels: [754, 1030] } as const;
    expect(isLargerThanCard(tiny)).toBe(false);
    expect(cardsFor([tiny], 800).map(isLargerThanCard)).toEqual([true]);
  });
});
