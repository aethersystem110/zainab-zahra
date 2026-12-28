/** Chooses from a painting itself what its work.json leaves open: colours for the page, spots for her name, pigments. */
import { frameOf, mountedAt } from '../../src/core/layout.ts';
import type { Colours, LetterSpots, Pigment, Point, WorkFile } from '../../src/core/types.ts';
import { hexToRgb, rgbToLab } from './colour.ts';
import type { Lab } from './colour.ts';
import { showsSomething } from './dabs.ts';
import { cutPixels } from './pixels.ts';
import type { Pixels } from './pixels.ts';
import { bestLetters, dotsIn, fieldOf, SCREEN, ZOOMS } from './suggest-letters.ts';
import type { Dots, Letters, Side } from './suggest-letters.ts';
import { coloursFrom, edgePixels, paintFor, pigmentsFrom, samplePixels, swatchesOf } from './suggest-palette.ts';
import type { Rect } from './windows.ts';
import type { WordSheet } from './words.ts';

/** What a work.json may leave out. */
export type Open = Pick<WorkFile, 'colours' | 'letters' | 'pigments'>;

export interface Chosen {
  readonly colours: Colours;
  readonly letters: LetterSpots;
  readonly pigments: readonly Pigment[];
}

export const isOpen = ({ colours, letters, pigments }: Open): boolean => !colours || !letters || !pigments;

/** Enough to see stripes and folds, small enough to try thousands of spots in a second. */
const FIELD_WIDTH = 640;

/** The width of a painting on a usual screen, for which the letters are judged. */
export const cardWidth = ({ width, height }: Rect): number =>
  mountedAt(frameOf(SCREEN.width, SCREEN.height), height / width).w;

/** The best three spots for each side. They count in shares of the shown part. */
export async function searchLetters(
  picture: Pixels, shown: Rect, colours: Colours, sheet: WordSheet, zooms: readonly number[] = ZOOMS,
): Promise<Letters> {
  const aspect = shown.height / shown.width;
  const width = Math.min(FIELD_WIDTH, shown.width);
  const reduced = await cutPixels(picture, shown, { width, height: Math.round(width * aspect) });
  const words = (side: Side): readonly Dots[] => [dotsIn(sheet, side, 'latin', aspect), dotsIn(sheet, side, 'urdu', aspect)];
  const field = fieldOf(reduced, colours);
  return bestLetters({ field, words: { left: words('left'), right: words('right') }, source: shown.width, card: cardWidth(shown) }, zooms);
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

export const tidyPoint = ([x, y]: Point): Point => [round(x), round(y)];

/** work.json counts in shares of the whole painting, not of the shown part. */
export const inPainting = (picture: Pixels, shown: Rect) => ([x, y]: Point): Point =>
  tidyPoint([(shown.left + x * shown.width) / picture.width, (shown.top + y * shown.height) / picture.height]);

/** The first choice of the search, as work.json would hold it. */
export function firstSpots({ zoom, left, right }: Letters, place: (at: Point) => Point): LetterSpots {
  const [one, other] = [left[0], right[0]];
  if (!one || !other) throw new Error('No spot of this painting could be judged. Is the shown part very small?');
  return { zoom, left: place(one.at), right: place(other.at) };
}

export function chooseColours(picture: Pixels, shown: Rect, { colours, pigments }: Open): Omit<Chosen, 'letters'> {
  const pixels = samplePixels(picture, shown);
  const swatches = colours?.paint && pigments ? [] : swatchesOf(pixels);
  const found = colours ?? coloursFrom(swatches, swatchesOf(edgePixels(picture, shown)));
  const page = rgbToLab(hexToRgb(found.page));
  const chosen: Colours = { ...found, paint: found.paint ?? paintFor(page, swatches) };
  const painting = pixels.map(rgbToLab);
  const shows = (lab: Lab): boolean => showsSomething(lab, page, painting);
  return {
    colours: chosen,
    pigments: pigments?.filter(({ hex }) => shows(rgbToLab(hexToRgb(hex))))
      ?? pigmentsFrom(swatches.filter(({ lab }) => shows(lab))),
  };
}

/** Everything a page needs, from work.json where it is written down and from the painting where it is not. */
export async function choose(picture: Pixels, shown: Rect, open: Open, sheet: WordSheet): Promise<Chosen> {
  const { colours, pigments } = chooseColours(picture, shown, open);
  const letters = open.letters
    ?? firstSpots(await searchLetters(picture, shown, colours, sheet), inPainting(picture, shown));
  return { colours, letters, pigments };
}
