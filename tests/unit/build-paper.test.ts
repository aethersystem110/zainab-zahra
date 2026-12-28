import { describe, expect, it } from 'vitest';
import { hexToRgb } from '../../scripts/lib/colour.ts';
import { chalkAt, cloudAt, onPaper, toothAt } from '../../scripts/lib/paper.ts';
import { WASLI } from '../../src/core/paper.ts';

const places = Array.from({ length: 4000 }, (_, i) => [(i * 37) % 1511, (i * 91) % 877] as const);
const averageOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

describe('the paper of the pages', () => {
  it('is rough around its colour: darker here, lighter there, and on the whole the same', () => {
    for (const hex of [WASLI, '#e2e7db', '#d0a368', '#2c3c44']) {
      const colour = hexToRgb(hex);
      for (const part of [0, 1, 2] as const) {
        const seen = places.map(([x, y]) => onPaper(colour, x, y)[part]);
        expect(Math.abs(averageOf(seen) - colour[part]), `${hex} ${part}`).toBeLessThan(8);
        expect(new Set(seen).size, `${hex} ${part}`).toBeGreaterThan(4);
        expect(Math.max(...seen) - Math.min(...seen), `${hex} ${part}`).toBeLessThan(100);
      }
    }
  });

  it('is the same paper for everybody, and never leaves the range of a colour', () => {
    expect(places.map(([x, y]) => onPaper([255, 255, 255], x, y))).toEqual(places.map(([x, y]) => onPaper([255, 255, 255], x, y)));
    for (const [x, y] of places) for (const value of [...onPaper([255, 255, 255], x, y), ...onPaper([0, 0, 0], x, y)]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(255);
    }
  });

  it('has a tooth, clouds and chalk within their bounds', () => {
    for (const [x, y] of places) {
      expect(Math.abs(toothAt(x, y))).toBeLessThan(1.4);
      expect(Math.abs(cloudAt(x, y))).toBeLessThanOrEqual(0.5);
      expect(chalkAt(x, y)).toBeGreaterThanOrEqual(0);
      expect(chalkAt(x, y)).toBeLessThanOrEqual(1);
    }
  });
});
