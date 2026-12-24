/** The painting used here tells its own places: red grows from left to right, green from top to bottom. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { makeWork } from '../../scripts/lib/pictures.ts';
import { readWords } from '../../scripts/lib/words.ts';
import type { WordSheet } from '../../scripts/lib/words.ts';
import type { LetterWindow, Point, Work, WorkFile } from '../../src/core/types.ts';

const [WIDTH, HEIGHT] = [1600, 2200];
const CROP = [0.1, 0.05, 0.9, 0.95] as const;
const SHOWN_WIDTH = 0.8 * WIDTH;

let folder: string;
let painting: string;
let sheet: WordSheet;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'zz-pictures-'));
  painting = join(folder, 'painting.jpg');
  const data = Buffer.alloc(WIDTH * HEIGHT * 3, 128);
  for (let i = 0; i < WIDTH * HEIGHT; i++)
    data.set([Math.round(((i % WIDTH) / WIDTH) * 255), Math.round((Math.floor(i / WIDTH) / HEIGHT) * 255)], i * 3);
  const picture = sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } });
  await picture.jpeg({ quality: 100, chromaSubsampling: '4:4:4' }).toFile(painting);
  sheet = await readWords(join(import.meta.dirname, '../../assets'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const FACTS = {
  title: 'Places', kind: 'abstract', date: '2026', crop: CROP, pigments: [],
  colours: { page: '#c96a33', name: '#4f8cc4', ink: '#24120a' },
} as const satisfies Omit<WorkFile, 'letters'>;

const make = (letters: WorkFile['letters']): Promise<Work> =>
  makeWork({ slug: 'places', position: 0, painting, work: { ...FACTS, letters } }, sheet, join(folder, 'places'));

/** WebP rounds single pixels by a few levels, so the mean of the pixels around a spot is read. */
const AROUND = 16;

/** Tells which place of the painting is seen at a spot (0 to 1) of a picture, or of one half of letters.webp. */
async function reader(file: string, halves: 1 | 2): Promise<(u: number, v: number, half?: 0 | 1) => Point> {
  const { data, info } = await sharp(join(folder, 'places', file)).raw().toBuffer({ resolveWithObject: true });
  const [width, height] = [info.width, info.height / halves];
  return (u, v, half = 0) => {
    const [x, y] = [Math.min(width - 1, Math.floor(u * width)), Math.min(height - 1, Math.floor(v * height))];
    // As many pixels on one side as on the other, so that the mean belongs to the spot.
    const [across, down] = [Math.min(AROUND, x, width - 1 - x), Math.min(AROUND, y, height - 1 - y)];
    let [red, green, count] = [0, 0, 0];
    for (let row = y - down; row <= y + down; row++)
      for (let column = x - across; column <= x + across; column++) {
        const at = ((row + half * height) * width + column) * info.channels;
        red += data[at] ?? 0;
        green += data[at + 1] ?? 0;
        count += 1;
      }
    return [red / count / 255, green / count / 255];
  };
}

function expectPlace(found: Point, wanted: Point): void {
  expect(Math.abs(found[0] - wanted[0]), `across: ${found[0]} instead of ${wanted[0]}`).toBeLessThan(0.006);
  expect(Math.abs(found[1] - wanted[1]), `down: ${found[1]} instead of ${wanted[1]}`).toBeLessThan(0.006);
}

it.each(['card.webp', 'full.webp'])('%s shows the part inside "crop"', async (file) => {
  await make({ zoom: 5, left: [0.5, 0.5], right: [0.5, 0.5] });
  const placeAt = await reader(file, 1);
  const inPainting = (u: number, v: number): Point => [
    CROP[0] + u * (CROP[2] - CROP[0]), CROP[1] + v * (CROP[3] - CROP[1]),
  ];
  for (const [u, v] of [[0.05, 0.05], [0.5, 0.25], [0.95, 0.95]] as const) expectPlace(placeAt(u, v), inPainting(u, v));
});

it.each<[string, number, Point, Point]>([
  ['in the middle', 5, [0.4, 0.5], [0.6, 0.3]],
  ['at the edges', 5, [0.02, 0.03], [0.98, 0.97]],
  ['with a window as wide as the painting', 2, [0.2, 0.5], [0.7, 0.9]],
])('letters.webp and its numbers lead to the spots: %s', async (_, zoom, left, right) => {
  const { letters } = await make({ zoom, left, right });
  const placeAt = await reader('letters.webp', 2);
  // The site has one size for both words.
  expect([letters.left.w, letters.left.h]).toEqual([letters.right.w, letters.right.h]);
  const look = (half: 0 | 1, spot: Point, { u, v, w, h }: LetterWindow): void => {
    // Steps away from the word's centre, in shown widths, as the site counts them.
    for (const [dx, dy] of [[0, 0], [0.1, 0.06], [-0.1, -0.06]] as const) {
      const [x, y] = [u + dx / w, v + dy / h];
      if (x < 0 || x > 1 || y < 0 || y > 1) continue;
      expectPlace(placeAt(x, y, half), [spot[0] + (dx * SHOWN_WIDTH) / WIDTH, spot[1] + (dy * SHOWN_WIDTH) / HEIGHT]);
    }
  };
  look(0, left, letters.left);
  look(1, right, letters.right);
});
