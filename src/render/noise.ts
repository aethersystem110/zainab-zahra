export const NOISE_SIZE = 256;

/** Small, fast and always the same: every visitor sees the same brush strokes. */
export const randomFrom = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const noiseBytes = (): Uint8Array<ArrayBuffer> => {
  const next = randomFrom(20261224);
  return Uint8Array.from({ length: NOISE_SIZE * NOISE_SIZE * 4 }, () => Math.floor(next() * 256));
};
