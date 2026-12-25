/**
 * Her name as shapes: assets/words.png holds, for every pixel, how far the edge of the nearest letter is.
 * And the line that stands under a museum painting in the pictures for shared links.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { OutputInfo } from 'sharp';

export type WordId = 'zainab' | 'zahra' | 'zainabUrdu' | 'zahraUrdu';

export interface Word {
  /** Column and row of the word's cell. The ink is centred in it. */
  readonly cell: readonly [number, number];
  /** Size of the ink as a share of the cell. */
  readonly width: number;
  readonly height: number;
  /** Ink above and below the baseline, in units of the font size. */
  readonly ascent: number;
  readonly descent: number;
  /** Font size as a share of the cell's width. */
  readonly em: number;
}

interface Measures {
  readonly cell: { readonly w: number; readonly h: number; readonly spread: number };
  readonly words: Readonly<Record<WordId, Word>>;
}

/** A line of text in its final size, one byte a pixel: 255 where the ink is. */
export interface Line {
  readonly pixels: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface WordSheet extends Measures {
  /** One byte a pixel: 128 on an edge, more inside the letters, less outside. */
  readonly pixels: Uint8Array;
  readonly width: number;
  /** "Museum painting, not her work" */
  readonly notHers: Line;
}

const EDGE = 128;
const STEPS = 127;

export const WORD_FILES = ['words.json', 'words.png', 'not-hers.png'] as const;

const greyPixels = (file: string): Promise<{ data: Buffer; info: OutputInfo }> =>
  sharp(file).extractChannel(0).raw().toBuffer({ resolveWithObject: true });

export async function readWords(folder: string): Promise<WordSheet> {
  const measures = JSON.parse(await readFile(join(folder, 'words.json'), 'utf8')) as Measures;
  const [{ data, info }, line] = await Promise.all([
    greyPixels(join(folder, 'words.png')),
    greyPixels(join(folder, 'not-hers.png')),
  ]);
  const { w, h } = measures.cell;
  if (info.width !== w * 2 || info.height !== h * 2 || info.channels !== 1)
    throw new Error(`assets/words.png should be ${w * 2} x ${h * 2} in grey. Make it again with scripts/bake-words.mjs.`);
  const notHers = { pixels: line.data, width: line.info.width, height: line.info.height };
  return { ...measures, pixels: data, width: info.width, notHers };
}

const clamp = (value: number, high: number): number => Math.min(high, Math.max(0, value));

/** Pixels of the sheet from a point of the word's cell to the nearest edge. Positive inside the letters. */
export function distanceAt(sheet: WordSheet, word: Word, x: number, y: number): number {
  const { w, h, spread } = sheet.cell;
  // Pixel centres lie at .5, and a point outside the cell reads the cell's empty border.
  const column = clamp(x - 0.5, w - 1);
  const row = clamp(y - 0.5, h - 1);
  const [left, top] = [Math.floor(column), Math.floor(row)];
  const [across, down] = [column - left, row - top];
  const read = (dx: number, dy: number): number => {
    const at = (word.cell[1] * h + Math.min(top + dy, h - 1)) * sheet.width + word.cell[0] * w + Math.min(left + dx, w - 1);
    return sheet.pixels[at] ?? 0;
  };
  const upper = read(0, 0) * (1 - across) + read(1, 0) * across;
  const lower = read(0, 1) * (1 - across) + read(1, 1) * across;
  return ((upper * (1 - down) + lower * down - EDGE) / STEPS) * spread;
}
