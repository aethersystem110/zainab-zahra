/** The picture for shared links: the painting between the two words of her name. */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { OverlayOptions } from 'sharp';
import type { Colours, LetterWindow, Script } from '../../src/core/types.ts';
import { hexToRgb, mix, rgbToLab } from './colour.ts';
import type { Lab, Rgb } from './colour.ts';
import { OG, RULED, ogLayout } from './og-layout.ts';
import type { NamePlace } from './og-layout.ts';
import { cutPixels, encode } from './pixels.ts';
import type { Pixels } from './pixels.ts';
import type { Rect } from './windows.ts';
import { distanceAt } from './words.ts';
import type { WordSheet } from './words.ts';

/** Some chat apps ignore pictures that are much heavier than this. */
export const OG_BYTES = 250_000;
const QUALITIES = [90, 84, 78, 70, 60, 48];

/** Between these distances from the page colour the name colour fades out. The site does the same. */
const VANISHING = 0.07;
const CLEAR = 0.17;
const NAME_SHARE = 0.72;

/** The ink line round the letters: pixels wide, and how much of the painting it covers. */
const OUTLINE = 1.6;
const OUTLINE_STRENGTH = 0.92;

export interface OgSource {
  /** The whole painting, and the part of it that is shown. */
  readonly picture: Pixels;
  readonly shown: Rect;
  readonly aspect: number;
  readonly colours: Colours;
  readonly script: Script;
  readonly zoom: number;
  /** The details behind the left and the right word, in pixels and as the browser knows them. */
  readonly rects: readonly [Rect, Rect];
  readonly letters: readonly [LetterWindow, LetterWindow];
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Moves a colour toward the name colour where it would vanish in the page. */
export function readable(pixel: Rgb, page: Lab, name: Rgb): Rgb {
  const [lightness, a, b] = rgbToLab(pixel);
  // A difference in hue separates letter and page better than one in lightness, so it counts for more.
  const distance = Math.hypot(1.1 * (lightness - page[0]), 1.7 * (a - page[1]), 1.7 * (b - page[2]));
  const clear = clamp01((distance - VANISHING) / (CLEAR - VANISHING));
  return mix(pixel, name, NAME_SHARE * (1 - clear * clear * (3 - 2 * clear)));
}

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
  const [page, name, ink] = [rgbToLab(hexToRgb(colours.page)), hexToRgb(colours.name), hexToRgb(colours.ink)];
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
    data.set([...mix(readable(fillColour(fill, dx, dy), page, name), ink, line / alpha), Math.round(alpha * 255)], i * 4);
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

async function encodeLight(picture: Pixels): Promise<Buffer> {
  for (const quality of QUALITIES) {
    const file = await encode(picture).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
    if (file.length <= OG_BYTES) return file;
  }
  throw new Error(`The picture for shared links does not get below ${OG_BYTES} bytes.`);
}

export async function writeOg(source: OgSource, sheet: WordSheet, file: string): Promise<void> {
  const { picture, shown, colours, letters, rects, zoom } = source;
  const { painting, names } = ogLayout(source.aspect, source.script, sheet);
  const { data: middle } = await cutPixels(picture, shown, painting);
  const drawn = await Promise.all(([0, 1] as const).map(async (side) => {
    const window = letters[side];
    const size = { width: Math.round(window.w * zoom * painting.width), height: Math.round(window.h * zoom * painting.width) };
    return drawName(sheet, names[side], { detail: await cutPixels(picture, rects[side], size), window }, colours);
  }));
  const { data } = await sharp({ create: { ...OG, channels: 3, background: colours.page } })
    .composite([
      ...drawLines(painting, colours),
      { input: Buffer.from(middle), raw: { width: painting.width, height: painting.height, channels: 3 }, left: painting.left, top: painting.top },
      ...drawn,
    ])
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  await writeFile(file, await encodeLight({ data, ...OG }));
}
