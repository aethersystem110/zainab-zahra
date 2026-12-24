import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { hexToRgb, rgbToLab } from '../../scripts/lib/colour.ts';
import { mirrored, readable } from '../../scripts/lib/og.ts';
import { OG, RULED, ogLayout, scriptAt } from '../../scripts/lib/og-layout.ts';
import { distanceAt, readWords } from '../../scripts/lib/words.ts';

const words = await readWords(join(import.meta.dirname, '../../assets'));
const ruled = RULED.reduce((sum, { pixels }) => sum + pixels, 0);

describe('the word sheet', () => {
  it('is positive inside a letter, negative outside, near zero on an edge', () => {
    const { cell } = words;
    const zainab = words.words.zainab;
    const row = Array.from({ length: cell.w }, (_, x) => distanceAt(words, zainab, x + 0.5, cell.h / 2));
    expect(Math.max(...row)).toBeGreaterThan(8);
    expect(row[0]).toBeLessThan(-40);
    const crossings = row.filter((d, i) => Math.sign(d) !== Math.sign(row[i + 1] ?? d));
    expect(crossings.length).toBeGreaterThan(6);
    for (const d of crossings) expect(Math.abs(d)).toBeLessThan(2);
  });

  it('never reads a neighbouring word', () => {
    expect(distanceAt(words, words.words.zainab, words.cell.w + 200, words.cell.h / 2)).toBeLessThan(-40);
    expect(distanceAt(words, words.words.zahraUrdu, -200, -200)).toBeLessThan(-40);
  });
});

describe('the script of a folio', () => {
  it('alternates, Latin first', () => {
    expect([0, 1, 2, 3].map(scriptAt)).toEqual(['latin', 'urdu', 'latin', 'urdu']);
  });
});

describe('the layout of the picture for shared links', () => {
  it('puts a tall painting in the middle, 470 high', () => {
    const { painting } = ogLayout(1.4, 'latin', words);
    expect(painting.height).toBe(470);
    expect(painting.width).toBe(336);
    expect(painting.left * 2 + painting.width).toBe(OG.width);
    expect(painting.top * 2 + painting.height).toBe(OG.height);
  });

  it('keeps room for the words beside a wide painting and keeps its proportions', () => {
    const { painting } = ogLayout(0.7, 'latin', words);
    expect(painting.width).toBeLessThanOrEqual(440);
    expect(painting.height / painting.width).toBeCloseTo(0.7, 2);
  });

  it.each([
    ['latin', 'zainab', 'zahra'],
    ['urdu', 'zahraUrdu', 'zainabUrdu'],
  ] as const)('sets %s with %s on the left and %s on the right', (script, left, right) => {
    const { names } = ogLayout(1.4, script, words);
    expect(names.map(({ word }) => word)).toEqual([left, right]);
    expect(names[0].x).toBeLessThan(names[1].x);
  });

  it.each([0.6, 1, 1.35, 1.7, 2.4])('keeps both words clear of the lines and the border at aspect %f', (aspect) => {
    for (const script of ['latin', 'urdu'] as const) {
      const { painting, names } = ogLayout(aspect, script, words);
      const free = painting.left - ruled;
      names.forEach(({ word, x, y, scale }, side) => {
        const halfWidth = (words.words[word].width * words.cell.w * scale) / 2;
        const halfHeight = (words.words[word].height * words.cell.h * scale) / 2;
        const [from, to] = side === 0 ? [0, free] : [OG.width - free, OG.width];
        expect(x - halfWidth).toBeGreaterThan(from + 8);
        expect(x + halfWidth).toBeLessThan(to - 8);
        expect(y - halfHeight).toBeGreaterThan(40);
        expect(y + halfHeight).toBeLessThan(OG.height - 40);
      });
    }
  });

  it('sets both words in one size on one line', () => {
    for (const script of ['latin', 'urdu'] as const) {
      const lines = ogLayout(1.4, script, words).names.map(({ word, y, scale }) => {
        const { em, ascent, descent } = words.words[word];
        const size = em * words.cell.w * scale;
        return { size, baseline: y + ((ascent - descent) / 2) * size };
      });
      expect(lines[0]?.size).toBeCloseTo(lines[1]?.size ?? 0, 6);
      expect(lines[0]?.baseline).toBeCloseTo(lines[1]?.baseline ?? 0, 6);
    }
  });
});

describe('the colour inside the letters', () => {
  const page = hexToRgb('#c96a33');
  const name = hexToRgb('#4f8cc4');
  const pageLab = rgbToLab(page);

  it('moves toward the name colour where it would vanish in the page', () => {
    const [lightness, a, b] = rgbToLab(readable(page, pageLab, name));
    expect(Math.hypot(lightness - pageLab[0], a - pageLab[1], b - pageLab[2])).toBeGreaterThan(0.1);
  });

  it('leaves a colour alone that is far from the page', () => {
    expect(readable([240, 235, 220], pageLab, name)).toEqual([240, 235, 220]);
  });
});

describe('reading past the edge of a detail', () => {
  it('mirrors', () => {
    expect([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((at) => mirrored(at, 3))).toEqual([2, 1, 0, 0, 1, 2, 2, 1, 0, 0]);
  });
});
