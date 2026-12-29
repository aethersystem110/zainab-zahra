/** Looks for the spots of a picture that fill her name well: of one strong colour, and clear of the page. */
import { frameOf } from '../../src/core/layout.ts';
import { smoothstep } from '../../src/core/math.ts';
import { widthInLetters, wordsOf } from '../../src/core/name.ts';
import type { Colours, Point, Script } from '../../src/core/types.ts';
import { chroma, hexToRgb, rgbToLab } from './colour.ts';
import type { Lab } from './colour.ts';
import type { Pixels } from './pixels.ts';
import { distanceAt } from './words.ts';
import type { WordSheet } from './words.ts';

export const SIDES = ['left', 'right'] as const;
export type Side = (typeof SIDES)[number];

/** The enlargements that are tried. Thin letters need calm colours, so only close details will do. */
export const ZOOMS: readonly number[] = [6, 7, 8, 9, 10, 12, 14];

/** The window the letters are judged for: a usual laptop. */
export const SCREEN = { width: 1440, height: 900 } as const;

/** Points inside the letters of one word, from its middle, in widths of the picture on the card. */
export interface Dots {
  readonly x: Float32Array;
  readonly y: Float32Array;
}

/** The shown picture, reduced, and how well each of its pixels stands out from the page. */
export interface Field {
  readonly width: number;
  readonly height: number;
  /** Lightness, green to red, blue to yellow, relative to the page. */
  readonly off: Float32Array;
  /** 1 where the painting is clear of the page, 0 where it has the colour of the page and only the outline shows. */
  readonly clear: Float32Array;
  readonly strength: Float32Array;
  /** How much the colour changes from one pixel to the next. */
  readonly change: Float32Array;
}

/** Every value goes from 0, bad, to 1, good. Only `sharpness` is a plain number. */
export interface Score {
  readonly total: number;
  /** Share of the letters that stands out from the page. */
  readonly clear: number;
  /** Distance from the page colour, in light and shade as much as in hue. */
  readonly distance: number;
  /** Brush marks and fine lines, as opposed to a flat area. */
  readonly richness: number;
  readonly strength: number;
  /** Letters that are partly lighter and partly darker than the page fall apart. */
  readonly unity: number;
  /** Share of the letters that lies inside the picture. */
  readonly inside: number;
  /** Pixels of the painting for one of the screen. */
  readonly sharpness: number;
}

/** `at` is a share of the width and the height of the shown picture. */
export interface Spot {
  readonly at: Point;
  readonly score: Score;
}

export interface Letters {
  readonly zoom: number;
  readonly left: readonly Spot[];
  readonly right: readonly Spot[];
}

export interface Search {
  readonly field: Field;
  /** The words each side is used for: Latin and Urdu. */
  readonly words: Readonly<Record<Side, readonly Dots[]>>;
  /** Width of the shown picture in pixels of painting.jpg. */
  readonly source: number;
  /** Width of the shown picture on the card, in pixels of the screen. */
  readonly card: number;
}

/**
 * Closer to the page than the first number a colour vanishes in it; from the second on it stands out.
 * A difference in hue separates letter and page better than one in lightness, so it counts for more.
 */
const VANISHING = 0.07;
const CLEAR = 0.17;
const WEIGHTS: Lab = [1.1, 1.7, 1.7];

/** Dots along one side of the square cell that holds a word. */
const DOTS = 68;

/** `aspect` is the height of the shown picture divided by its width. */
export function dotsIn(sheet: WordSheet, side: Side, script: Script, aspect: number): Dots {
  const index = SIDES.indexOf(side) as 0 | 1;
  const word = sheet.words[wordsOf(script)[index]];
  const frame = frameOf(SCREEN.width, SCREEN.height);
  const { cell } = sheet;
  const middles = (length: number): readonly number[] => Array.from({ length: DOTS }, (_, i) => ((i + 0.5) / DOTS) * length);
  const dots = middles(cell.h).flatMap((y) => middles(cell.w).map((x) => [x, y] as const)).filter(([x, y]) => distanceAt(sheet, word, x, y) > 0);
  // pixels of the sheet, first in type sizes and then in widths of the picture
  const scale = 1 / (word.em * cell.w * widthInLetters(script, frame, aspect));
  return {
    x: Float32Array.from(dots, ([x]) => (x - cell.w / 2) * scale),
    y: Float32Array.from(dots, ([, y]) => (y - cell.h / 2) * scale),
  };
}

function changeOf(off: Float32Array, width: number, height: number): Float32Array {
  const between = (one: number, two: number): number =>
    Math.hypot(off[two]! - off[one]!, off[two + 1]! - off[one + 1]!, off[two + 2]! - off[one + 2]!);
  const change = new Float32Array(width * height);
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const at = (y * width + x) * 3;
      change[y * width + x] = between(at, at + 3) + between(at, at + width * 3);
    }
  }
  return change;
}

const offPage = (lab: Lab, page: Lab): Lab =>
  [WEIGHTS[0] * (lab[0] - page[0]), WEIGHTS[1] * (lab[1] - page[1]), WEIGHTS[2] * (lab[2] - page[2])];

/** 0 for a pixel that would vanish in the page, 1 for one that is clear of it. */
export const clearOf = (lab: Lab, page: Lab): number => smoothstep(VANISHING, CLEAR, Math.hypot(...offPage(lab, page)));

export function fieldOf({ data, width, height }: Pixels, colours: Pick<Colours, 'page'>): Field {
  const page = rgbToLab(hexToRgb(colours.page));
  const off = new Float32Array(width * height * 3);
  const clear = new Float32Array(width * height);
  const strength = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const pixel = rgbToLab([data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!]);
    off.set(offPage(pixel, page), i * 3);
    clear[i] = clearOf(pixel, page);
    strength[i] = chroma(pixel);
  }
  return { width, height, off, clear, strength, change: changeOf(off, width, height) };
}

/** What the letters see at one spot. All but `inside` are averages over the dots inside the picture. */
interface Seen {
  readonly inside: number;
  readonly clear: number;
  readonly distance: number;
  readonly strength: number;
  readonly change: number;
  readonly spread: number;
  readonly unity: number;
  /** How much darker or lighter than the page they are on the whole. */
  readonly contrast: number;
}

/** Beyond this distance from the page a colour does not get any easier to see. */
const FAR = 0.36;

/** Called for thousands of spots with about a thousand dots each, so the sums are plain numbers. */
function look(field: Field, dots: Dots, [atX, atY]: Point, zoom: number): Seen {
  const { width, height, off } = field;
  const [left, top, scale] = [atX * width, atY * height, width / zoom];
  let [count, clear, distance, length, strength, change, squares, sumL, sumA, sumB] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < dots.x.length; i++) {
    const x = Math.floor(left + dots.x[i]! * scale);
    const y = Math.floor(top + dots.y[i]! * scale);
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const at = y * width + x;
    const l = off[at * 3]!;
    const a = off[at * 3 + 1]!;
    const b = off[at * 3 + 2]!;
    const square = l * l + a * a + b * b;
    const apart = Math.sqrt(square);
    count += 1;
    clear += field.clear[at]!;
    distance += Math.min(FAR, apart);
    length += apart;
    strength += field.strength[at]!;
    change += field.change[at]!;
    squares += square;
    sumL += l;
    sumA += a;
    sumB += b;
  }
  const n = Math.max(1, count);
  const middle = Math.hypot(sumL, sumA, sumB);
  return {
    inside: count / dots.x.length, clear: clear / n, distance: distance / n, strength: strength / n, change: change / n,
    spread: Math.sqrt(Math.max(0, squares / n - (middle / n) ** 2)),
    unity: length > 0 ? middle / length : 0,
    contrast: Math.abs(sumL) / n / WEIGHTS[0],
  };
}

/** Width of a stroke of her name on the screen: colours that change within it make a letter lively. */
const STROKE = 34;

/** With fewer pixels of the painting for one of the screen, letters look soft. In thin ones that does not show for long. */
const ENOUGH_PIXELS = 0.2;

/** Less enlarged than this, the painting is a small picture in the letters and no longer a detail. */
const A_DETAIL = 4.5;

/** The worse of the two words counts, because the page is drawn with either. */
export function scoreSpot({ field, words, source, card }: Search, side: Side, spot: Point, zoom: number): Score {
  const seen = words[side].map((dots) => look(field, dots, spot, zoom));
  const worst = (key: keyof Seen): number => Math.min(...seen.map((one) => one[key]));
  // in letters as thin as hers two colours are a letter in pieces, but one colour with its brush marks is alive
  const calm = 1 - 0.6 * smoothstep(0.04, 0.2, Math.max(...seen.map(({ spread }) => spread)));
  const sharpness = source / (zoom * card);
  const [clear, inside, unity] = [worst('clear'), worst('inside'), worst('unity')];
  const lively = smoothstep(0.03, 0.3, (worst('change') * STROKE * field.width) / (zoom * card));
  const richness = lively;
  const distance = 0.3 * (worst('distance') / FAR) + 0.7 * Math.min(1, worst('contrast') / 0.6);
  const strength = Math.min(1, worst('strength') / 0.13);
  const fit = Math.min(1, sharpness / ENOUGH_PIXELS) ** 0.6 * Math.min(1, zoom / A_DETAIL) ** 0.35;
  // a thin letter that takes the colour of the page is gone, and one of two colours falls apart
  const total = clear ** 4 * inside ** 5 * unity ** 3 * calm * fit * (0.75 * distance + 0.1 * richness + 0.15 * strength);
  return { total, clear, distance, richness, strength, unity, inside, sharpness };
}

const ACROSS = 36;

/** Centres to try: an even grid. */
export function candidatesIn({ width, height }: Pick<Field, 'width' | 'height'>): readonly Point[] {
  const middles = (count: number): readonly number[] => Array.from({ length: count }, (_, i) => (i + 0.5) / count);
  const across = middles(ACROSS);
  return middles(Math.max(1, Math.round((ACROSS * height) / width))).flatMap((y) => across.map((x): Point => [x, y]));
}

/** The best spots that lie well apart from each other and from the ones to avoid. `gap` is a share of the width. */
export function pickApart(
  spots: readonly Spot[], count: number, gap: number, { width, height }: Pick<Field, 'width' | 'height'>, avoid: readonly Point[] = [],
): readonly Spot[] {
  // The words are wider than high, so spots above each other share less than spots side by side.
  const apart = (one: Point, two: Point): boolean =>
    Math.hypot(one[0] - two[0], ((one[1] - two[1]) * height * 1.6) / width) > gap;
  return spots
    .toSorted((one, two) => two.score.total - one.score.total)
    .reduce<readonly Spot[]>((picked, spot) => {
      const free = picked.length < count && [...avoid, ...picked.map(({ at }) => at)].every((at) => apart(at, spot.at));
      return free ? [...picked, spot] : picked;
    }, []);
}

/** The best spots for one enlargement, three for each side. */
export function lettersAt(search: Search, zoom: number): Letters {
  const { field } = search;
  const best = (side: Side, avoid: readonly Point[]): readonly Spot[] =>
    pickApart(candidatesIn(field).map((at) => ({ at, score: scoreSpot(search, side, at, zoom) })), 3, 0.75 / zoom, field, avoid);
  const left = best('left', []);
  return { zoom, left, right: best('right', left.slice(0, 1).map(({ at }) => at)) };
}

const worth = ({ left, right }: Letters): number => (left[0]?.score.total ?? 0) + (right[0]?.score.total ?? 0);

export function bestLetters(search: Search, zooms: readonly number[] = ZOOMS): Letters {
  const [first, ...others] = zooms.map((zoom) => lettersAt(search, zoom));
  if (!first) throw new Error('No enlargement was given to try.');
  return others.reduce((best, one) => (worth(one) > worth(best) ? one : best), first);
}
