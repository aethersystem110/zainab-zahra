/** The picture for shared links: the painting between the two words of her name. */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { OverlayOptions } from 'sharp';
import type { Colours, LetterWindow, Script } from '../../src/core/types.ts';
import { hexToRgb, mix } from './colour.ts';
import type { Rgb } from './colour.ts';
import { OG, RULED, ogLayout } from './og-layout.ts';
import type { NamePlace, OgLayout } from './og-layout.ts';
import { onPaper } from './paper.ts';
import { cutPixels, encode } from './pixels.ts';
import type { Pixels } from './pixels.ts';
import type { Rect } from './windows.ts';
import { distanceAt } from './words.ts';
import type { Line, WordSheet } from './words.ts';

/** Some chat apps ignore pictures that are much heavier than this. */
export const OG_BYTES = 250_000;
const QUALITIES = [90, 84, 78, 70, 60, 48];

/** The ink line round the letters: pixels wide, and how much of the painting it covers. */
export const OUTLINE = 1.1;
export const OUTLINE_STRENGTH = 0.5;
/** A drop of ink in the colour of thin letters. On the site they are smaller and need more of it. */
export const INKED = 0.2;

export interface OgSource {
  /** The whole painting, and the part of it that is shown. */
  readonly picture: Pixels;
  readonly shown: Rect;
  readonly aspect: number;
  readonly colours: Colours;
  readonly script: Script;
  /** A museum painting stands between the words of her name here too, so a line under it says that it is not hers. */
  readonly hers: boolean;
  readonly zoom: number;
  /** The details behind the left and the right word, in pixels and as the browser knows them. */
  readonly rects: readonly [Rect, Rect];
  readonly letters: readonly [LetterWindow, LetterWindow];
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** A word that reaches past the edge of its detail reads the detail backwards from there. */
export function mirrored(at: number, length: number): number {
  const turn = ((at % (2 * length)) + 2 * length) % (2 * length);
  return turn < length ? turn : 2 * length - 1 - turn;
}

/** The detail behind a word, drawn at the enlargement of the site, with the spot under the word's centre. */
interface Fill {
  readonly detail: Pixels;
  readonly window: LetterWindow;
}

function fillColour({ detail, window }: Fill, dx: number, dy: number): Rgb {
  const x = mirrored(Math.floor(window.u * detail.width + dx), detail.width);
  const y = mirrored(Math.floor(window.v * detail.height + dy), detail.height);
  const at = (y * detail.width + x) * 3;
  return [detail.data[at] ?? 0, detail.data[at + 1] ?? 0, detail.data[at + 2] ?? 0];
}

/** Whole pixels around the ink of a word, with room for the outline. */
function inkBox(sheet: WordSheet, { word, x, y, scale }: NamePlace): Rect {
  const { width, height } = sheet.words[word];
  const [halfWidth, halfHeight] = [(width * sheet.cell.w * scale) / 2 + 3, (height * sheet.cell.h * scale) / 2 + 3];
  const left = Math.floor(x - halfWidth);
  const top = Math.floor(y - halfHeight);
  return { left, top, width: Math.ceil(x + halfWidth) - left, height: Math.ceil(y + halfHeight) - top };
}

/** One word, cut out of its detail, as a picture with soft edges. */
function drawName(sheet: WordSheet, place: NamePlace, fill: Fill, colours: Colours): OverlayOptions {
  const box = inkBox(sheet, place);
  const ink = hexToRgb(colours.ink);
  const data = Buffer.alloc(box.width * box.height * 4);
  for (let i = 0; i < box.width * box.height; i++) {
    const dx = box.left + (i % box.width) + 0.5 - place.x;
    const dy = box.top + Math.floor(i / box.width) + 0.5 - place.y;
    const inside = place.scale * distanceAt(
      sheet, sheet.words[place.word], dx / place.scale + sheet.cell.w / 2, dy / place.scale + sheet.cell.h / 2,
    );
    const line = OUTLINE_STRENGTH * clamp01(OUTLINE / 2 + 0.5 - Math.abs(inside));
    const alpha = line + clamp01(inside + 0.5) * (1 - line);
    if (alpha === 0) continue;
    data.set([...mix(mix(fillColour(fill, dx, dy), ink, INKED), ink, line / alpha), Math.round(alpha * 255)], i * 4);
  }
  return { input: data, raw: { width: box.width, height: box.height, channels: 4 }, left: box.left, top: box.top };
}

/** Flat rectangles from the outside in; the painting then covers the innermost one. */
function drawLines(painting: Rect, colours: Colours): readonly OverlayOptions[] {
  return RULED.map(({ colour }, i): OverlayOptions => {
    const reach = RULED.slice(0, i + 1).reduce((sum, { pixels }) => sum + pixels, 0);
    const size = { width: painting.width + reach * 2, height: painting.height + reach * 2 };
    return {
      input: { create: { ...size, channels: 3, background: colours[colour] } },
      left: painting.left - reach,
      top: painting.top - reach,
    };
  }).toReversed();
}

/** A line of text in one colour. */
function drawLine({ pixels, width, height }: Line, colour: string, { left, top }: OgLayout['line']): OverlayOptions {
  const data = Buffer.alloc(width * height * 4);
  pixels.forEach((ink, i) => data.set([...hexToRgb(colour), ink], i * 4));
  return { input: data, raw: { width, height, channels: 4 }, left, top };
}

/** Half as rough as on the site, because the grain of the paper makes the file heavy. */
function drawPage(page: string): Buffer {
  const colour = hexToRgb(page);
  const data = Buffer.alloc(OG.width * OG.height * 3);
  for (let i = 0; i < OG.width * OG.height; i++) data.set(onPaper(colour, i % OG.width, Math.floor(i / OG.width), 0.5), i * 3);
  return data;
}

async function encodeLight(picture: Pixels): Promise<Buffer> {
  for (const quality of QUALITIES) {
    const file = await encode(picture).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
    if (file.length <= OG_BYTES) return file;
  }
  throw new Error(`The picture for shared links does not get below ${OG_BYTES} bytes.`);
}

export async function writeOg(source: OgSource, sheet: WordSheet, file: string): Promise<void> {
  const { picture, shown, colours, letters, rects, zoom } = source;
  const { painting, names, line } = ogLayout(source.aspect, source.script, sheet, source.hers);
  const { data: middle } = await cutPixels(picture, shown, painting);
  const drawn = await Promise.all(([0, 1] as const).map(async (side) => {
    const window = letters[side];
    const size = { width: Math.round(window.w * zoom * painting.width), height: Math.round(window.h * zoom * painting.width) };
    return drawName(sheet, names[side], { detail: await cutPixels(picture, rects[side], size), window }, colours);
  }));
  const { data } = await sharp(drawPage(colours.page), { raw: { ...OG, channels: 3 } })
    .composite([
      // the painting lies on top of the inner ends of the words
      ...drawn,
      ...drawLines(painting, colours),
      { input: Buffer.from(middle), raw: { width: painting.width, height: painting.height, channels: 3 }, left: painting.left, top: painting.top },
      ...(source.hers ? [] : [drawLine(sheet.notHers, colours.ink, line)]),
    ])
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await writeFile(file, await encodeLight({ data, ...OG }));
}
