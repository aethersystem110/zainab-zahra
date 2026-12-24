import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, difference, inkFor, parseHex, toHex, toLab, type Rgb } from '../../src/core/colour.ts';
import type { WorkFile } from '../../src/core/types.ts';
import { allFinite, seeded } from './core.fixture.ts';

const random = seeded(3);
const MANY: readonly Rgb[] = Array.from({ length: 4000 }, () => parseHex(toHex([random(), random(), random()])));

const folder = new URL('../../content/works/', import.meta.url);
const works = readdirSync(folder).map((slug) => ({
  slug,
  ...(JSON.parse(readFileSync(new URL(`${slug}/work.json`, folder), 'utf8')) as WorkFile),
}));

describe('hex colours', () => {
  it('survive the way to numbers and back', () => {
    for (const c of MANY) expect(parseHex(toHex(c))).toEqual(c);
    expect(toHex(parseHex('#FFfaF0'))).toBe('#fffaf0');
  });

  it('stay valid when a number lies outside 0 to 1', () => {
    expect(toHex([-0.2, 0.5, 1.7])).toBe('#0080ff');
  });

  it.each(['', '#fff', '8f8db4', '#8f8db4ff', '#8f8dbg', ' #8f8db4'])('refuses %j', (text) => {
    expect(() => parseHex(text)).toThrow('is not a colour');
  });
});

describe('contrast', () => {
  it('lies between 1 and 21, whichever colour comes first', () => {
    expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 9);
    MANY.slice(1).forEach((c, i) => {
      const value = contrast(c, MANY[i]!);
      expect(value).toBe(contrast(MANY[i]!, c));
      expect(value >= 1 && value <= 21).toBe(true);
    });
  });
});

describe('ink', () => {
  it('of every work that names its colours reads on its own page', () => {
    const weak = works.filter(({ colours }) => colours && contrast(parseHex(colours.page), parseHex(colours.ink)) < 4.5);
    expect(weak.map((w) => w.slug)).toEqual([]);
  });

  it('is dark on light pages and light on dark ones', () => {
    expect(contrast(inkFor([1, 1, 1]), [0, 0, 0])).toBeLessThan(3);
    expect(contrast(inkFor([0, 0, 0]), [1, 1, 1])).toBeLessThan(3);
  });

  // inkFor has only a soft black and a soft white: 4.1 on the orange red #c8502b of the rosette
  it('reads on every page colour that a visitor can pick', () => {
    const weak = MANY.filter((page) => contrast(parseHex(toHex(inkFor(page))), page) < 4.5);
    expect(weak.map(toHex)).toEqual([]);
  });
});

describe('OKLab', () => {
  it('gives white a lightness of 1 and greys no colour', () => {
    expect(toLab([1, 1, 1])[0]).toBeCloseTo(1, 4);
    for (const v of [0, 0.2, 0.5, 0.9]) expect(Math.hypot(toLab([v, v, v])[1], toLab([v, v, v])[2])).toBeLessThan(1e-3);
  });

  it('gives finite numbers and a distance that is 0 only for the same colour', () => {
    MANY.slice(1).forEach((c, i) => {
      const other = MANY[i]!;
      expect(allFinite(toLab(c))).toBe(true);
      expect(difference(c, c)).toBe(0);
      expect(difference(c, other)).toBeCloseTo(difference(other, c), 12);
      if (toHex(c) !== toHex(other)) expect(difference(c, other)).toBeGreaterThan(0);
    });
  });
});
