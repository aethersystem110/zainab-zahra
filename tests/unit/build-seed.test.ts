import { describe, expect, it } from 'vitest';
import { seedColours, seedText } from '../../scripts/lib/seed.ts';
import { SEED_H, SEED_W } from '../../src/core/types.ts';

type Paint = (x: number, y: number) => readonly [number, number, number];
const WIDTH = SEED_W * 4;
const HEIGHT = SEED_H * 4;
const picture = (paint: Paint): Uint8Array =>
  Uint8Array.from({ length: WIDTH * HEIGHT * 3 }, (_, i) => {
    const pixel = Math.floor(i / 3);
    return paint(pixel % WIDTH, Math.floor(pixel / WIDTH))[i % 3] ?? 0;
  });
const cellAt = (seed: Uint8Array, column: number, row: number): number[] => {
  const start = (row * SEED_W + column) * 3;
  return [...seed.slice(start, start + 3)];
};

describe('the seed', () => {
  it('has one colour for every cell, as base64 bytes', () => {
    const text = seedText(picture(() => [201, 106, 51]), WIDTH, HEIGHT);
    const bytes = Buffer.from(text, 'base64');
    expect(bytes.length).toBe(SEED_W * SEED_H * 3);
    expect(bytes.toString('base64')).toBe(text);
    expect(cellAt(bytes, 0, 0)).toEqual([201, 106, 51]);
    expect(cellAt(bytes, SEED_W - 1, SEED_H - 1)).toEqual([201, 106, 51]);
  });

  it('keeps the colour of the more saturated half instead of the grey average', () => {
    const seed = seedColours(picture((x) => (x % 2 === 0 ? [200, 40, 30] : [128, 128, 128])), WIDTH, HEIGHT);
    expect(cellAt(seed, 5, 5)).toEqual([200, 40, 30]);
  });

  it('runs row by row from the top left', () => {
    const seed = seedColours(
      picture((x, y) => (y < HEIGHT / 2 ? (x < WIDTH / 2 ? [250, 0, 0] : [0, 160, 0]) : [0, 0, 250])),
      WIDTH, HEIGHT,
    );
    expect(cellAt(seed, 0, 0)).toEqual([250, 0, 0]);
    expect(cellAt(seed, SEED_W - 1, 0)).toEqual([0, 160, 0]);
    expect(cellAt(seed, 0, SEED_H - 1)).toEqual([0, 0, 250]);
  });

  it('takes any picture of at least one pixel per cell and refuses less', () => {
    expect(seedColours(new Uint8Array(13 * 17 * 3).fill(90), 13, 17)).toHaveLength(SEED_W * SEED_H * 3);
    expect(() => seedColours(new Uint8Array(5 * 5 * 3), 5, 5)).toThrow('too small');
  });

  it('refuses pixels that do not match the size', () => {
    expect(() => seedColours(new Uint8Array(10), WIDTH, HEIGHT)).toThrow('bytes');
  });
});
