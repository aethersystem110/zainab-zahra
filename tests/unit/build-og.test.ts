import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { mirrored, writeOg, type OgSource } from '../../scripts/lib/og.ts';
import { OG, RULED, ogLayout, scriptAt } from '../../scripts/lib/og-layout.ts';
import { distanceAt, readWords } from '../../scripts/lib/words.ts';
import { GAP } from '../../src/core/name.ts';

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
  it('puts a tall painting in the middle, 560 high', () => {
    const { painting } = ogLayout(1.4, 'latin', words);
    expect(painting.height).toBe(560);
    expect(painting.width).toBe(400);
    expect(painting.left * 2 + painting.width).toBe(OG.width);
    expect(painting.top * 2 + painting.height).toBe(OG.height);
  });

  it('keeps room for the words beside a wide painting and keeps its proportions', () => {
    const { painting } = ogLayout(0.7, 'latin', words);
    expect(painting.width).toBeLessThanOrEqual(600);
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

  it.each([0.6, 1, 1.35, 1.7, 2.4])('keeps both words inside the border and a little way off the frame at aspect %f', (aspect) => {
    for (const script of ['latin', 'urdu'] as const) {
      const { painting, names } = ogLayout(aspect, script, words);
      const free = painting.left - ruled;
      names.forEach(({ word, x, y, scale }, side) => {
        const halfWidth = (words.words[word].width * words.cell.w * scale) / 2;
        const halfHeight = (words.words[word].height * words.cell.h * scale) / 2;
        const [outer, inner] = side === 0 ? [x - halfWidth, x + halfWidth] : [OG.width - x - halfWidth, OG.width - x + halfWidth];
        expect(outer).toBeGreaterThan(24);
        expect(free - inner).toBeCloseTo((GAP * (painting.width + 2 * ruled)) / 432, 6);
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

describe('the line under a museum painting', () => {
  it.each([0.6, 0.89, 1.4, 2.4])('stands in the middle below the frame, with air above and below it, at aspect %f', (aspect) => {
    const { painting, line } = ogLayout(aspect, 'latin', words, false);
    expect(line.left + words.notHers.width / 2).toBeCloseTo(OG.width / 2, -0.4);
    expect(line.top - (painting.top + painting.height + ruled)).toBeGreaterThan(14);
    expect(OG.height - (line.top + words.notHers.height)).toBeGreaterThan(14);
  });

  it('is there only while the painting is not hers, in the ink of the page', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'og-'));
    const picture = { data: Buffer.alloc(300 * 420 * 3, 120), width: 300, height: 420 };
    const whole = { left: 0, top: 0, width: 300, height: 420 };
    const spot = { u: 0.5, v: 0.5, w: 1, h: 1 };
    const source: Omit<OgSource, 'hers'> = {
      picture, shown: whole, aspect: 1.4, script: 'latin', zoom: 2, rects: [whole, whole], letters: [spot, spot],
      colours: { page: '#ffffff', paint: '#ffffff', name: '#00ff00', ink: '#101010' },
    };
    const { line } = ogLayout(1.4, 'latin', words, false);
    const { painting } = ogLayout(1.4, 'latin', words);
    const below = painting.top + painting.height + ruled + 4;
    const darkest = async (hers: boolean): Promise<number> => {
      const file = join(folder, `${hers}.jpg`);
      await writeOg({ ...source, hers }, words, file);
      const under = hers ? { ...line, top: below, height: OG.height - below } : { ...line, height: words.notHers.height };
      const { data } = await sharp(file).extract({ ...under, width: words.notHers.width })
        .greyscale().raw().toBuffer({ resolveWithObject: true });
      return Math.min(...data);
    };
    try {
      expect(await darkest(false)).toBeLessThan(60);
      // nothing but the grain of the paper
      expect(await darkest(true)).toBeGreaterThan(225);
    } finally {
      await rm(folder, { recursive: true });
    }
  });
});

describe('reading past the edge of a detail', () => {
  it('mirrors', () => {
    expect([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((at) => mirrored(at, 3))).toEqual([2, 1, 0, 0, 1, 2, 2, 1, 0, 0]);
  });
});
