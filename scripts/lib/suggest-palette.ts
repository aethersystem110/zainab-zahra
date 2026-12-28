/** Colours for a page, picked from single pixels of the painting: an average of many would be mud. */
import { clamp } from '../../src/core/math.ts';
import { WASLI } from '../../src/core/paper.ts';
import type { Colours, Pigment } from '../../src/core/types.ts';
import { chroma, contrast, hexToRgb, labToRgb, mix, rgbToLab } from './colour.ts';
import type { Lab, Rgb } from './colour.ts';
import type { Pixels } from './pixels.ts';
import { clearOf } from './suggest-letters.ts';
import { namesFor } from './suggest-names.ts';
import type { Rect } from './windows.ts';

/** A pixel of the painting. */
interface Seen {
  readonly rgb: Rgb;
  readonly lab: Lab;
}

/** A colour of the painting, shown by one of its own pixels. */
export interface Swatch extends Seen {
  /** Share of the pixels that have nearly this colour. */
  readonly share: number;
}

const LOOKED_AT = 40_000;
/** Pixels in one cube of this size in OKLab count as the same colour. */
const CUBE = 0.035;
/** Less than this share is dust or noise, not a colour of the painting. */
const LEAST_SHARE = 0.0015;
/** Below this strength a colour is a grey, and its hue says little. */
const GREY = 0.022;
const LEAST_CONTRAST = 4.5;

export const toHex = (rgb: Rgb): string => `#${rgb.map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;

export const apartness = (one: Lab, two: Lab): number =>
  Math.hypot(one[0] - two[0], one[1] - two[1], one[2] - two[2]);

/** Smallest turn from one hue to the other, in degrees. */
export function turnBetween(one: Lab, two: Lab): number {
  const turn = Math.abs(Math.atan2(one[2], one[1]) - Math.atan2(two[2], two[1])) * (180 / Math.PI);
  return Math.min(turn, 360 - turn);
}

/** Real pixels, evenly spread over a part of the picture. */
export function samplePixels(picture: Pixels, part: Rect, most = LOOKED_AT): readonly Rgb[] {
  const step = Math.max(1, Math.ceil(Math.sqrt((part.width * part.height) / most)));
  const [columns, rows] = [Math.floor(part.width / step), Math.floor(part.height / step)];
  return Array.from({ length: columns * rows }, (_, i): Rgb => {
    const x = part.left + (i % columns) * step;
    const y = part.top + Math.floor(i / columns) * step;
    const at = (y * picture.width + x) * 3;
    return [picture.data[at] ?? 0, picture.data[at + 1] ?? 0, picture.data[at + 2] ?? 0];
  });
}

/** Pixels from a strip along the four edges, where the picture meets the page. */
export function edgePixels(picture: Pixels, { left, top, width, height }: Rect): readonly Rgb[] {
  const strip = Math.max(1, Math.round(Math.min(width, height) * 0.07));
  const parts: readonly Rect[] = [
    { left, top, width, height: strip },
    { left, top: top + height - strip, width, height: strip },
    { left, top, width: strip, height },
    { left: left + width - strip, top, width: strip, height },
  ];
  return parts.flatMap((part) => samplePixels(picture, part, LOOKED_AT / 8));
}

const cubeOf = (lab: Lab): string => lab.map((value) => Math.floor(value / CUBE)).join(' ');

function groupAlike(pixels: readonly Seen[]): readonly (readonly Seen[])[] {
  const groups = new Map<string, Seen[]>();
  for (const pixel of pixels) {
    const group = groups.get(cubeOf(pixel.lab));
    if (group) group.push(pixel);
    else groups.set(cubeOf(pixel.lab), [pixel]);
  }
  return [...groups.values()];
}

/** The strongest tenth of the pixels with this hue and about this lightness begins at the pixel that is returned. */
function strongestLike(colour: Seen, pixels: readonly Seen[]): Seen {
  if (chroma(colour.lab) < GREY) return colour;
  const alike = pixels
    .filter(({ lab }) => Math.abs(lab[0] - colour.lab[0]) < 0.06 && turnBetween(lab, colour.lab) < 9)
    .toSorted((one, two) => chroma(one.lab) - chroma(two.lab));
  return alike[Math.floor(alike.length * 0.9)] ?? colour;
}

/** The colours of a painting at their strongest, the most common first. */
export function swatchesOf(colours: readonly Rgb[]): readonly Swatch[] {
  const pixels = colours.map((rgb): Seen => ({ rgb, lab: rgbToLab(rgb) }));
  return groupAlike(pixels)
    .filter((members) => members.length >= LEAST_SHARE * pixels.length)
    .flatMap((members): readonly Swatch[] => {
      const middle = members[Math.floor(members.length / 2)];
      return middle ? [{ ...strongestLike(middle, pixels), share: members.length / pixels.length }] : [];
    })
    .toSorted((one, two) => two.share - one.share);
}

/** Share of the pixels that have nearly this colour, whatever cube they fell into. */
const areaOf = (lab: Lab, swatches: readonly Swatch[]): number =>
  swatches.filter((other) => apartness(other.lab, lab) < 0.05).reduce((sum, { share }) => sum + share, 0);

/** How much a colour catches the eye: strong colours first, then large areas. */
const presence = ({ lab, share }: Swatch): number =>
  Math.min(share, 0.25) ** 0.25 * (0.16 + Math.min(chroma(lab), 0.19) / 0.19);

/** Below the first distance two colours of a painting look like one. A painting of few colours gets the later limits. */
const TOO_ALIKE = [0.11, 0.08, 0.055];
const FAR_APART = 0.26;
const FEWEST = 4;

/** The next colour that stands out and is not yet there, or null when nothing new is left. */
function nextColour(swatches: readonly Swatch[], chosen: readonly Swatch[], alike: number): Swatch | null {
  const rated = swatches.map((swatch) => {
    const off = Math.min(FAR_APART, ...chosen.map(({ lab }) => apartness(lab, swatch.lab)));
    return { swatch, off, value: presence(swatch) * (off / FAR_APART) ** 1.6 };
  });
  const best = rated
    .filter(({ off }) => chosen.length === 0 || off >= alike)
    .reduce<(typeof rated)[number] | null>((found, one) => (found === null || one.value > found.value ? one : found), null);
  return best?.swatch ?? null;
}

/** Up to `most` colours that stand out and are far apart from each other, with plain names. */
export function pigmentsFrom(swatches: readonly Swatch[], most = 5): readonly Pigment[] {
  const wide = swatches.map((swatch) => ({ ...swatch, share: areaOf(swatch.lab, swatches) }));
  const add = (chosen: readonly Swatch[], alike: number, wanted: number): readonly Swatch[] => {
    const next = chosen.length < wanted ? nextColour(wide, chosen, alike) : null;
    return next ? add([...chosen, next], alike, wanted) : chosen;
  };
  const [first = 0, ...closer] = TOO_ALIKE;
  const chosen = closer.reduce((found, alike) => add(found, alike, Math.min(FEWEST, most)), add([], first, most));
  const names = namesFor(chosen.map(({ lab }) => lab));
  return chosen.map(({ rgb }, i) => ({ name: names[i] ?? '', hex: toHex(rgb) }));
}

/** The largest clear colour of the painting that also reaches its edges, so that the picture sits in the page. */
function pageFrom(swatches: readonly Swatch[], edges: readonly Swatch[]): Swatch {
  const usable = edges.filter(({ lab }) => lab[0] > 0.2 && lab[0] < 0.94);
  const choice = usable.length > 0 ? usable : edges;
  const value = ({ lab }: Swatch): number =>
    Math.sqrt(areaOf(lab, edges) * areaOf(lab, swatches)) * (0.1 + Math.min(chroma(lab), 0.13) / 0.13);
  const first = choice[0];
  if (!first) throw new Error('The painting is too small or too uneven to pick colours from.');
  return choice.reduce((best, one) => (value(one) > value(best) ? one : best), first);
}

/** The strongest colour that is clearly not the page. */
function accentFrom(swatches: readonly Swatch[], page: Seen): Seen {
  const value = ({ lab, share }: Swatch): number =>
    Math.min(0.4, apartness(lab, page.lab)) * (0.05 + chroma(lab)) * Math.min(share, 0.04) ** 0.2;
  return swatches.reduce<Swatch | null>((best, one) => (best === null || value(one) > value(best) ? one : best), null) ?? page;
}

/** Nearly black or nearly white with a breath of the page's hue, whichever can be read on it. */
export function inkOn(page: Lab): string {
  const hue = Math.atan2(page[2], page[1]);
  // The hue of a grey is an accident of rounding, so it must not colour the ink.
  const breath = Math.min(1, chroma(page) / GREY);
  const tinted = (lightness: number, strength: number): string =>
    toHex(labToRgb([lightness, Math.cos(hue) * strength * breath, Math.sin(hue) * strength * breath]));
  const on = toHex(labToRgb(page));
  const dark = [0.24, 0.2, 0.16, 0.12, 0].map((lightness) => tinted(lightness, lightness * 0.12));
  const light = [0.93, 0.95, 0.97, 0.985, 1].map((lightness) => tinted(lightness, (1 - lightness) * 0.35));
  const [first, second] = contrast(tinted(0, 0), on) >= contrast(tinted(1, 0), on) ? [dark, light] : [light, dark];
  const readable = [...first, ...second].find((ink) => contrast(ink, on) >= LEAST_CONTRAST);
  if (!readable) throw new Error(`No ink can be read on the page colour ${on}.`);
  return readable;
}

/** The ruled lines round a painting have the name colour. Can they be seen on the page? */
const isSeenOn = (page: Seen, name: Rgb): boolean => clearOf(rgbToLab(name), page.lab) > 0.95;

const PAPER = rgbToLab(hexToRgb(WASLI));

/** A colour of the painting as a thin wash on wasli: the hue stays, the paper shines through, and it is always light. */
export function quiet(colour: Lab): Rgb {
  const strength = Math.min(1, Math.min(0.036, 0.012 + 0.28 * chroma(colour)) / Math.max(chroma(colour), GREY));
  const lightness = 0.93 - 0.05 * clamp((0.93 - colour[0]) / 0.5, 0, 1);
  return labToRgb([lightness, colour[1] * strength + PAPER[1] * 0.4, colour[2] * strength + PAPER[2] * 0.4]);
}

/** Wet paint is neither nearly black nor nearly white, or one would take it for ink or for water. */
const wet = ([lightness, a, b]: Lab): Rgb => labToRgb([clamp(lightness, 0.5, 0.84), a, b]);

/** What a page is thrown in when only the page was chosen: a stronger colour of the painting with about its hue. */
export function paintFor(page: Lab, swatches: readonly Swatch[]): string {
  const alike = swatches.filter(({ lab }) => chroma(lab) > 1.5 * chroma(page) && lab[0] < page[0] - 0.05 && turnBetween(lab, page) < 30);
  const best = alike.reduce<Swatch | null>((found, one) => (found === null || presence(one) > presence(found) ? one : found), null);
  return toHex(wet(best?.lab ?? [page[0] - 0.16, page[1] * 2.2, page[2] * 2.2]));
}

/** `edges` are the colours along the edges of the picture, `swatches` those of all of it. */
export function coloursFrom(swatches: readonly Swatch[], edges: readonly Swatch[]): Colours {
  const found = pageFrom(swatches, edges);
  const rgb = quiet(found.lab);
  const page: Seen = { rgb, lab: rgbToLab(rgb) };
  const accent = accentFrom(swatches, page);
  const ink = inkOn(page.lab);
  // In a painting of one colour nothing stands out. Then a tone between the page and the ink has to do.
  const name = isSeenOn(page, accent.rgb) ? accent.rgb : mix(page.rgb, hexToRgb(ink), 0.6);
  return { page: toHex(page.rgb), paint: toHex(wet(found.lab)), name: toHex(name), ink };
}
