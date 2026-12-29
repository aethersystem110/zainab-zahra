/** One picture to judge suggestions by: her name filled with each spot, larger than on the site, so that one can see it. */
import sharp from 'sharp';
import type { OverlayOptions } from 'sharp';
import { frameOf } from '../../src/core/layout.ts';
import { widthInLetters, wordsOf } from '../../src/core/name.ts';
import type { Colours, LetterWindow, Pigment, Point, Script } from '../../src/core/types.ts';
import { hexToRgb, mix } from './colour.ts';
import { mirrored, OUTLINE, OUTLINE_STRENGTH } from './og.ts';
import { cut, cutPixels } from './pixels.ts';
import type { Pixels } from './pixels.ts';
import { SCREEN, SIDES } from './suggest-letters.ts';
import type { Side } from './suggest-letters.ts';
import { fitInside, letterRect, letterWindow } from './windows.ts';
import type { Rect } from './windows.ts';
import { distanceAt } from './words.ts';
import type { WordSheet } from './words.ts';

/** A spot, shown in the Latin and the Urdu word that it would fill. */
export interface Cell {
  readonly side: Side;
  readonly at: Point;
  readonly zoom: number;
  /** Short mark on the small painting, such as "L1". */
  readonly mark: string;
  readonly caption: string;
}

export interface SheetSource {
  readonly picture: Pixels;
  readonly shown: Rect;
  /** Width of the painting on the card, in pixels of the screen. */
  readonly card: number;
  readonly colours: Colours;
  readonly pigments: readonly Pigment[];
  readonly cells: readonly Cell[];
}

const PANEL = 380;
const CELL = { width: 500, height: 530 } as const;
const COLUMNS = 3;

const share = (value: number): number => Math.min(1, Math.max(0, value));
const escaped = (words: string): string => words.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const label = (x: number, y: number, words: string, ink: string): string =>
  `<text x="${x}" y="${y}" fill="${ink}" font-family="sans-serif" font-size="15">${escaped(words)}</text>`;

interface Fill {
  readonly detail: Pixels;
  readonly window: LetterWindow;
}

/** The detail behind a word, cut the way the build and the browser cut it. */
async function fillFor({ picture, shown, card }: SheetSource, { at, zoom }: Cell): Promise<Fill> {
  const rect = letterRect(picture, shown.width, at, zoom);
  const window = letterWindow(picture, shown.width, at, rect);
  const size = { width: Math.round(window.w * zoom * card), height: Math.round(window.h * zoom * card) };
  return { detail: await cutPixels(picture, rect, size), window };
}

/** One word around its middle, as a picture with soft edges. */
function drawWord(sheet: WordSheet, side: Side, script: Script, { detail, window }: Fill, { colours, shown, card }: SheetSource) {
  const index = SIDES.indexOf(side) as 0 | 1;
  const word = sheet.words[wordsOf(script)[index]];
  const frame = frameOf(SCREEN.width, SCREEN.height);
  // as large beside the enlarged painting as on the site
  const scale = card / widthInLetters(script, frame, shown.height / shown.width) / (word.em * sheet.cell.w);
  const width = Math.ceil(word.width * sheet.cell.w * scale) + 6;
  const height = Math.ceil(word.height * sheet.cell.h * scale) + 6;
  const ink = hexToRgb(colours.ink);
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const dx = (i % width) + 0.5 - width / 2;
    const dy = Math.floor(i / width) + 0.5 - height / 2;
    const inside = scale * distanceAt(sheet, word, dx / scale + sheet.cell.w / 2, dy / scale + sheet.cell.h / 2);
    const line = OUTLINE_STRENGTH * share(OUTLINE / 2 + 0.5 - Math.abs(inside));
    const alpha = line + share(inside + 0.5) * (1 - line);
    if (alpha === 0) continue;
    const x = mirrored(Math.floor(window.u * detail.width + dx), detail.width);
    const y = mirrored(Math.floor(window.v * detail.height + dy), detail.height);
    const from = (y * detail.width + x) * 3;
    const pixel = [detail.data[from]!, detail.data[from + 1]!, detail.data[from + 2]!] as const;
    data.set([...mix(pixel, ink, line / alpha), Math.round(alpha * 255)], i * 4);
  }
  return { data, width, height };
}

/** Latin above Urdu, both in the middle of their cell. */
async function drawCell(source: SheetSource, cell: Cell, position: number, sheet: WordSheet): Promise<readonly OverlayOptions[]> {
  const fill = await fillFor(source, cell);
  const left = PANEL + (position % COLUMNS) * CELL.width;
  const top = Math.floor(position / COLUMNS) * CELL.height;
  const place = (script: Script, middle: number): OverlayOptions => {
    const { data, width, height } = drawWord(sheet, cell.side, script, fill, source);
    return {
      input: data,
      raw: { width, height, channels: 4 },
      left: Math.round(left + (CELL.width - width) / 2),
      top: Math.round(top + middle - height / 2),
    };
  };
  return [place('latin', 112), place('urdu', 358)];
}

/** The painting with the spots marked, and the colours below it. */
async function drawPanel({ picture, shown, colours, pigments, cells }: SheetSource): Promise<readonly OverlayOptions[]> {
  const room = fitInside({ width: shown.width * 330, height: shown.height * 330 }, 560);
  const scale = Math.min(1, 330 / room.width);
  const size = { width: Math.round(room.width * scale), height: Math.round(room.height * scale) };
  const marks = cells.map(({ at, mark }) => {
    const x = 25 + ((at[0] * picture.width - shown.left) / shown.width) * size.width;
    const y = 30 + ((at[1] * picture.height - shown.top) / shown.height) * size.height;
    return `<circle cx="${x}" cy="${y}" r="13" fill="${colours.page}" stroke="${colours.ink}"/>` +
      `<text x="${x}" y="${y + 4.5}" fill="${colours.ink}" font-family="sans-serif" font-size="12" text-anchor="middle">${escaped(mark)}</text>`;
  });
  const named = [['page', colours.page], ['name', colours.name], ['ink', colours.ink], ...pigments.map(({ name, hex }) => [name, hex])];
  const swatches = named.map(([name = '', hex = ''], i) => {
    const y = 60 + size.height + i * 44;
    return `<rect x="25" y="${y}" width="60" height="34" fill="${hex}" stroke="${colours.ink}"/>${label(97, y + 22, `${name} ${hex}`, colours.ink)}`;
  });
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${PANEL}" height="${60 + size.height + named.length * 44}">${marks.join('')}${swatches.join('')}</svg>`;
  return [
    { input: await cut(picture, shown, size).png().toBuffer(), left: 25, top: 30 },
    { input: Buffer.from(drawing), left: 0, top: 0 },
  ];
}

/** A JPEG with the painting on the left and the cells, three in a row, beside it. */
export async function drawSheet(source: SheetSource, sheet: WordSheet): Promise<Buffer> {
  const { cells, colours } = source;
  const rows = Math.ceil(cells.length / COLUMNS);
  const size = { width: PANEL + COLUMNS * CELL.width, height: Math.max(rows * CELL.height, 1010) };
  const captions = cells.map(({ caption }, i) =>
    label(PANEL + (i % COLUMNS) * CELL.width + 24, Math.floor(i / COLUMNS) * CELL.height + 26, caption, colours.ink));
  const words = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}">${captions.join('')}</svg>`);
  const [panel, ...drawn] = await Promise.all([drawPanel(source), ...cells.map((cell, i) => drawCell(source, cell, i, sheet))]);
  return sharp({ create: { ...size, channels: 3, background: colours.page } })
    .composite([...panel, ...drawn.flat(), { input: words, left: 0, top: 0 }])
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
