/** The tiny colour grid a painting is made of before its picture has arrived. */
import { SEED_H, SEED_W } from '../../src/core/types.ts';
import { chroma, labToRgb, rgbToLab } from './colour.ts';
import type { Lab, Rgb } from './colour.ts';

const average = (labs: readonly Lab[], channel: 0 | 1 | 2): number =>
  labs.reduce((sum, lab) => sum + lab[channel], 0) / labs.length;

/** A plain average turns busy parts grey. The more colourful half of the pixels keeps the grid lively. */
function livelyColour(labs: readonly Lab[]): Rgb {
  const colourful = labs.toSorted((one, two) => chroma(two) - chroma(one)).slice(0, Math.ceil(labs.length / 2));
  return labToRgb([average(colourful, 0), average(colourful, 1), average(colourful, 2)]);
}

function cellPixels(pixels: Uint8Array, width: number, height: number, column: number, row: number): readonly Lab[] {
  const labs: Lab[] = [];
  const right = Math.floor(((column + 1) * width) / SEED_W);
  const bottom = Math.floor(((row + 1) * height) / SEED_H);
  for (let y = Math.floor((row * height) / SEED_H); y < bottom; y++)
    for (let x = Math.floor((column * width) / SEED_W); x < right; x++) {
      const at = (y * width + x) * 3;
      labs.push(rgbToLab([pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0]));
    }
  return labs;
}

/** Takes the shown picture as red, green, blue bytes and gives one colour per cell, row by row. */
export function seedColours(pixels: Uint8Array, width: number, height: number): Uint8Array {
  if (pixels.length !== width * height * 3)
    throw new Error(`Expected ${width * height * 3} bytes for a picture of ${width} x ${height}, got ${pixels.length}.`);
  if (width < SEED_W || height < SEED_H)
    throw new Error(`A picture of ${width} x ${height} is too small for a grid of ${SEED_W} x ${SEED_H}.`);
  const cells = Array.from({ length: SEED_W * SEED_H }, (_, cell) =>
    livelyColour(cellPixels(pixels, width, height, cell % SEED_W, Math.floor(cell / SEED_W))),
  );
  return Uint8Array.from(cells.flat());
}

export const seedText = (pixels: Uint8Array, width: number, height: number): string =>
  Buffer.from(seedColours(pixels, width, height)).toString('base64');
