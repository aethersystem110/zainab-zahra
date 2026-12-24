import { describe, expect, it } from 'vitest';
import { flowOf } from '../../src/render/flow.ts';
import { seeded } from './core.fixture.ts';

const SIZE = 24;

const picture = (w: number, h: number, light: (x: number, y: number) => number): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = light(i % w, Math.floor(i / w));
    data.set([v, v, v, 255], i * 4);
  }
  return data;
};

/** The direction in degrees from 0 to 180, and the certainty from 0 to 1, in the middle of the picture. */
const middle = (light: (x: number, y: number) => number): { readonly angle: number; readonly sure: number } => {
  const at = ((SIZE / 2) * SIZE + SIZE / 2) * 4;
  const [r, g, b] = flowOf(picture(SIZE, SIZE, light), SIZE, SIZE).slice(at, at + 3);
  const doubled = Math.atan2(g! / 127.5 - 1, r! / 127.5 - 1);
  return { angle: ((doubled * 90) / Math.PI + 180) % 180, sure: b! / 255 };
};

const edge = (degrees: number) => (x: number, y: number): number => {
  const a = (degrees * Math.PI) / 180;
  const side = -(x - SIZE / 2) * Math.sin(a) + (y - SIZE / 2) * Math.cos(a);
  return Math.min(255, Math.max(0, 128 + side * 60));
};

describe('the direction of the dabs', () => {
  it.each([15, 30, 45, 60, 90, 120, 135, 150, 165])('follows an edge that runs at %i degrees', (degrees) => {
    const { angle, sure } = middle(edge(degrees));
    expect(Math.abs(angle - degrees)).toBeLessThan(4);
    expect(sure).toBeGreaterThan(0.8);
  });

  it('is level along a level edge', () => {
    const { angle } = middle(edge(0));
    expect(Math.min(angle, 180 - angle)).toBeLessThan(4);
  });

  it('is not claimed where the picture is plain', () => {
    for (const grey of [0, 90, 255]) expect(middle(() => grey).sure).toBe(0);
  });

  it('has one value for every pixel, for any size, even one pixel', () => {
    const random = seeded(70);
    for (const [w, h] of [[1, 1], [1, 9], [56, 1], [56, 41], [7, 80]] as const) {
      const out = flowOf(picture(w, h, () => random() * 255), w, h);
      expect(out).toHaveLength(w * h * 4);
      expect(out.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
    }
  });
});
