import { describe, expect, it } from 'vitest';
import { NOISE_SIZE, noiseBytes, randomFrom } from '../../src/render/noise.ts';

describe('the paper noise', () => {
  it('is the same for every visitor', () => {
    const [a, b] = [noiseBytes(), noiseBytes()];
    expect(a).toHaveLength(NOISE_SIZE * NOISE_SIZE * 4);
    expect(Buffer.compare(a, b)).toBe(0);
  });

  it('uses the whole range evenly', () => {
    const bytes = noiseBytes();
    const counts = new Uint32Array(16);
    for (const v of bytes) counts[v >> 4]! += 1;
    const share = bytes.length / 16;
    expect(counts.every((c) => Math.abs(c - share) < share * 0.05)).toBe(true);
  });

  it('comes from numbers from 0 up to, but never equal to, 1, for any seed', () => {
    for (const seed of [0, 1, -5, 2 ** 40, 0.5]) {
      const next = randomFrom(seed);
      for (let i = 0; i < 2000; i++) {
        const v = next();
        expect(v >= 0 && v < 1).toBe(true);
      }
    }
  });

  it('differs from seed to seed', () => {
    expect(randomFrom(1)()).not.toBe(randomFrom(2)());
  });
});
