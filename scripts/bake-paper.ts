/**
 * Makes src/styles/paper.webp, the tile behind the plain page: the paper of the painted page as light and shade alone, so
 * that any page colour can lie under it. Its edges fit each other. Run it again only if the paper should change:
 *   node scripts/bake-paper.ts
 */
import { join } from 'node:path';
import sharp from 'sharp';
import { lerp, smoothstep } from '../src/core/math.ts';
import { chalkAt, cloudAt, toothAt } from './lib/paper.ts';

const SIDE = 384;
/** Over so many pixels one edge passes into the other. */
const SEAM = 72;
const OUT = join(import.meta.dirname, '..', 'src', 'styles', 'paper.webp');

const lightAt = (x: number, y: number): number => 0.05 * toothAt(x, y) + 0.03 * cloudAt(x, y) + 0.02 * chalkAt(x, y);

/** Near the left and the upper edge the paper from beyond the opposite one comes in, so that the tile goes on in itself. */
function seamless(x: number, y: number): number {
  const [u, v] = [smoothstep(0, SEAM, x), smoothstep(0, SEAM, y)];
  const row = (at: number): number => lerp(lightAt(x + SIDE, at), lightAt(x, at), u);
  return lerp(row(y + SIDE), row(y), v);
}

const pixels = Uint8Array.from({ length: SIDE * SIDE }, (_, i) =>
  Math.round(Math.min(1, 0.972 + seamless(i % SIDE, Math.floor(i / SIDE))) * 255));
const { size } = await sharp(pixels, { raw: { width: SIDE, height: SIDE, channels: 1 } }).webp({ quality: 90, effort: 6 }).toFile(OUT);
console.log(`${OUT}: ${size} bytes`);
