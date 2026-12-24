import { clamp } from '../core/math.ts';

export const FLOW_WIDTH = 56;

type Grid = Float32Array;

const grid = (w: number, h: number, at: (x: number, y: number) => number): Grid =>
  Float32Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w)));

const blurred = (source: Grid, w: number, h: number): Grid =>
  grid(w, h, (x, y) => {
    let sum = 0;
    let weight = 0;
    for (let v = -2; v <= 2; v++) {
      for (let u = -2; u <= 2; u++) {
        const g = Math.exp(-(u * u + v * v) / 3);
        sum += g * source[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]!;
        weight += g;
      }
    }
    return sum / weight;
  });

/**
 * Which way the forms of a picture run, so that dabs can follow them.
 * Red and green hold the doubled angle, blue how sure we are.
 */
export const flowOf = (rgba: Uint8ClampedArray, w: number, h: number): Uint8Array<ArrayBuffer> => {
  const light = grid(w, h, (x, y) => {
    const i = (y * w + x) * 4;
    return (rgba[i]! * 0.3 + rgba[i + 1]! * 0.59 + rgba[i + 2]! * 0.11) / 255;
  });
  const at = (x: number, y: number): number => light[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)]!;
  const gx = grid(w, h, (x, y) => at(x + 1, y) - at(x - 1, y));
  const gy = grid(w, h, (x, y) => at(x, y + 1) - at(x, y - 1));
  const xx = blurred(gx.map((g) => g * g), w, h);
  const yy = blurred(gy.map((g) => g * g), w, h);
  const xy = blurred(gx.map((g, i) => g * gy[i]!), w, h);
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const spread = Math.hypot(xx[i]! - yy[i]!, 2 * xy[i]!);
    const energy = xx[i]! + yy[i]! + 1e-6;
    const cos2 = -(xx[i]! - yy[i]!) / (spread + 1e-6);
    const sin2 = (-2 * xy[i]!) / (spread + 1e-6);
    const sure = (spread / energy) * clamp(Math.sqrt(energy) * 9, 0, 1);
    out.set([(cos2 * 0.5 + 0.5) * 255, (sin2 * 0.5 + 0.5) * 255, sure * 255, 255], i * 4);
  }
  return out;
};
