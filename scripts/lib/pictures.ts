/** The pictures of one work, and what the browser needs to know about them. */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Point, Work, WorkFile } from '../../src/core/types.ts';
import { SEED_H, SEED_W } from '../../src/core/types.ts';
import { choose } from './choose.ts';
import { scriptAt } from './og-layout.ts';
import { writeOg } from './og.ts';
import { cut, cutPixels, decode, encode } from './pixels.ts';
import type { Pixels } from './pixels.ts';
import { seedText } from './seed.ts';
import { fitInside, halfPixels, letterRect, letterWindow, shownRect, tidy } from './windows.ts';
import type { Rect } from './windows.ts';
import type { WordSheet } from './words.ts';

export const FILES = {
  card: 'card.webp', small: 'small.webp', letters: 'letters.webp', full: 'full.webp', og: 'og.jpg',
} as const;

const CARD = { longest: 1500, quality: 82 };
/** Always shown reduced or on a very dense screen, where a little less quality cannot be seen. */
const SMALL = { longest: 1100, quality: 76 };
const FULL = { longest: 3400, quality: 80 };
const LETTERS_QUALITY = 80;
/** Just enough to give fine brush lines back the edge that reducing takes away. */
const LIGHTLY = { sigma: 0.5, m1: 0.4, m2: 1.2 };
/** Pixels across one cell of the seed: enough to tell colourful from grey ones. */
const CELL = 16;

export interface WorkSource {
  readonly slug: string;
  /** Place in the deck, from 0. */
  readonly position: number;
  readonly work: WorkFile;
  readonly painting: string;
}

type PixelSize = readonly [number, number];

async function writeCard(picture: Pixels, shown: Rect, file: string, { longest, quality }: typeof CARD): Promise<PixelSize> {
  const size = fitInside(shown, longest);
  const reduced = cut(picture, shown, size);
  const crisp = size.width < shown.width ? reduced.sharpen(LIGHTLY) : reduced;
  await crisp.webp({ quality, smartSubsample: true }).toFile(file);
  return [size.width, size.height];
}

async function writeFull(picture: Pixels, shown: Rect, file: string): Promise<PixelSize> {
  const size = fitInside(shown, FULL.longest);
  await cut(picture, shown, size).webp({ quality: FULL.quality, smartSubsample: true }).toFile(file);
  return [size.width, size.height];
}

/** Left word on top, right word below. Both details have the same size. */
async function writeLetters(picture: Pixels, rects: readonly [Rect, Rect], file: string): Promise<void> {
  const half = halfPixels(rects[0]);
  const halves = await Promise.all(rects.map((rect) => cutPixels(picture, rect, half)));
  const stacked = { data: Buffer.concat(halves.map(({ data }) => data)), width: half.width, height: half.height * 2 };
  await encode(stacked).webp({ quality: LETTERS_QUALITY, smartSubsample: true }).toFile(file);
}

async function seedOf(picture: Pixels, shown: Rect): Promise<string> {
  const size = { width: SEED_W * CELL, height: SEED_H * CELL };
  const { data } = await cutPixels(picture, shown, size);
  return seedText(data, size.width, size.height);
}

/** Makes the pictures of a work in `folder` and returns its entry for the manifest. */
export async function makeWork(source: WorkSource, sheet: WordSheet, folder: string): Promise<Work> {
  const { crop, colours: _colours, letters: _letters, pigments: _pigments, ...facts } = source.work;
  const picture = await decode(source.painting);
  const shown = shownRect(picture, crop);
  const { colours, letters, pigments } = await choose(picture, shown, source.work, sheet);
  const aspect = tidy(shown.height / shown.width);
  const around = (spot: Point): Rect => letterRect(picture, shown.width, spot, letters.zoom);
  const rects = [around(letters.left), around(letters.right)] as const;
  const left = letterWindow(picture, shown.width, letters.left, rects[0]);
  const right = letterWindow(picture, shown.width, letters.right, rects[1]);
  await mkdir(folder, { recursive: true });
  const og = { picture, shown, aspect, rects, letters: [left, right] as const, zoom: letters.zoom };
  const parts = [
    writeCard(picture, shown, join(folder, FILES.card), CARD),
    writeCard(picture, shown, join(folder, FILES.small), SMALL),
    writeFull(picture, shown, join(folder, FILES.full)),
    seedOf(picture, shown),
    writeLetters(picture, rects, join(folder, FILES.letters)),
    writeOg({ ...og, colours, script: scriptAt(source.position), hers: !source.work.standIn }, sheet, join(folder, FILES.og)),
  ] as const;
  // When one part fails the others finish first, so that nothing is written after the clean-up.
  await Promise.allSettled(parts);
  const [cardPixels, smallPixels, fullPixels, seed] = await Promise.all(parts);
  const at = (name: string): string => `art/${source.slug}/${name}`;
  return {
    slug: source.slug,
    ...facts,
    colours,
    pigments,
    aspect,
    files: {
      card: at(FILES.card), small: at(FILES.small), letters: at(FILES.letters), full: at(FILES.full), og: at(FILES.og),
    },
    cardPixels,
    smallPixels,
    fullPixels,
    letters: { zoom: letters.zoom, left, right },
    seed,
  };
}
