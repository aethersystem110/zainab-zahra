/**
 * Wasli for the pictures that are made here: the ones for shared links, and the tile behind the plain page. The painted
 * page draws the same paper by itself, see PAPER in src/render/shaders/common.ts; this follows it without the specks.
 */
import { lerp, mod, smoothstep } from '../../src/core/math.ts';
import { WASLI } from '../../src/core/paper.ts';
import { NOISE_SIZE, noiseBytes } from '../../src/render/noise.ts';
import { hexToRgb } from './colour.ts';
import type { Rgb } from './colour.ts';

const BYTES = noiseBytes();
const PAPER = hexToRgb(WASLI);

const at = (x: number, y: number): number => (BYTES[(mod(y, NOISE_SIZE) * NOISE_SIZE + mod(x, NOISE_SIZE)) * 4] ?? 0) / 255;
const soft = (t: number): number => t * t * (3 - 2 * t);

/** Smooth random numbers from 0 to 1, one for every whole step. */
function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [soft(x - i), soft(y - j)];
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}

function turned(angle: number, x: number, y: number): readonly [number, number] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [c * x + s * y, c * y - s * x];
}

/** The rough of the paper at a place: around 0, seldom more than 1 away from it. */
export function toothAt(x: number, y: number): number {
  const [a, b] = turned(9.4 * noise(x / 47 + 5, y / 47 + 5), x, y);
  const grain = (noise(x * 1.13, y * 1.13) - 0.5) * 0.8 + (noise(x * 0.47 + 31, y * 0.47 + 31) - 0.5) * 0.9;
  return grain + (noise(a * 0.09 + 77, b * 0.5 + 77) - 0.5) * 0.5;
}

/** Where chalk has stayed in it, from 0 to 1. */
export const chalkAt = (x: number, y: number): number =>
  smoothstep(0.42, 0.78, noise(x / 31 + 19, y / 31 + 19) * 0.5 + noise(x / 12 + 7, y / 12 + 7) * 0.32 + noise(x / 4.7, y / 4.7) * 0.18);

export const cloudAt = (x: number, y: number): number =>
  noise(x / 83 + 11, y / 83 + 11) * 0.55 + noise(x / 211 + 3, y / 211 + 3) * 0.45 - 0.5;

/** A colour as it lies on the paper at a place. rough: 1 = as on the site, less where a file has to stay small. */
export function onPaper(colour: Rgb, x: number, y: number, rough = 1): Rgb {
  const [tooth, cloud, white] = [toothAt(x, y) * rough, cloudAt(x, y), chalkAt(x, y)];
  const light = 1 + 0.036 * tooth + 0.016 * cloud + 0.007 * white;
  // the stronger the colour, the more even it lies
  const strong = Math.hypot(colour[0] - PAPER[0], colour[1] - PAPER[1], colour[2] - PAPER[2]) / 255;
  const uneven = 1 + (0.36 * cloud + 0.12 * tooth - 0.16 * white) / (1 + 3 * strong);
  const wash = (i: 0 | 1 | 2): number => {
    const value = (PAPER[i] + (colour[i] - PAPER[i]) * uneven) * light;
    return Math.min(255, Math.max(0, Math.round(value)));
  };
  return [wash(0), wash(1), wash(2)];
}
