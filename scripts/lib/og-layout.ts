/** Where everything goes in the 1200 x 630 picture for shared links. */
import { wordsOf } from '../../src/core/name.ts';
import type { Colours, Script } from '../../src/core/types.ts';
import type { Rect, Size } from './windows.ts';
import type { WordId, WordSheet } from './words.ts';

export const OG: Size = { width: 1200, height: 630 };

/** The ruled lines round the painting, from the inside out. The page colour makes the gaps. */
export const RULED: readonly { readonly pixels: number; readonly colour: keyof Colours }[] = [
  { pixels: 1, colour: 'ink' },
  { pixels: 2, colour: 'page' },
  { pixels: 3, colour: 'name' },
  { pixels: 2, colour: 'page' },
  { pixels: 1, colour: 'ink' },
];

const PAINTING_HEIGHT = 560;
/** A wide painting gets lower rather than taking the room of the words. */
const PAINTING_WIDTH = 600;

/** From the edge of the picture to the first letter. */
const MARGIN = 34;
/** Type sizes: larger than on the site, so that her name can still be read in a small preview. */
const SIZE = { latin: 104, urdu: 132 } as const;
/** Between each word and the painting, in widths of a painting that is 432 wide. */
export const GAP = 22;
/** From the frame to the line that says whose a museum painting is, and how high such a painting may be above it. */
const BELOW = 15;
const STAND_IN_HEIGHT = 496;

export interface NamePlace {
  readonly word: WordId;
  /** Centre of the word's ink, which is also the centre of its cell in the sheet. */
  readonly x: number;
  readonly y: number;
  /** Size of one pixel of the sheet in this picture. */
  readonly scale: number;
}

export interface OgLayout {
  readonly painting: Rect;
  readonly names: readonly [NamePlace, NamePlace];
  /** Upper left corner of the line under a museum painting. */
  readonly line: { readonly left: number; readonly top: number };
}

/** Latin and Urdu take turns through the deck, as on the site. */
export const scriptAt = (position: number): Script => (position % 2 === 0 ? 'latin' : 'urdu');

/** An even width and height keep the margins on both sides equal. */
const even = (value: number): number => Math.round(value / 2) * 2;

function placePainting(aspect: number, highest: number): Rect {
  const width = even(Math.min(PAINTING_WIDTH, highest / aspect));
  const height = Math.min(highest, even(width * aspect));
  return { left: (OG.width - width) / 2, top: (OG.height - height) / 2, width, height };
}

/** One word on each side of the painting. On the site her name is small, but here it says whose link this is. */
function placeNames({ left, width }: Rect, script: Script, sheet: WordSheet): readonly [NamePlace, NamePlace] {
  const ids = wordsOf(script);
  const gap = (GAP * width) / 432;
  const sizeOf = (id: WordId): number => ((left - MARGIN - gap) * sheet.words[id].em) / sheet.words[id].width;
  const size = Math.min(SIZE[script], ...ids.map(sizeOf));
  // Both words share a baseline; together they are centred beside the painting.
  const [ascent, descent] = [Math.max(...ids.map((id) => sheet.words[id].ascent)), Math.max(...ids.map((id) => sheet.words[id].descent))];
  const baseline = OG.height / 2 + ((ascent - descent) / 2) * size;
  const place = (id: WordId, side: -1 | 1): NamePlace => {
    const word = sheet.words[id];
    const fromMiddle = OG.width / 2 - left + gap + (word.width / word.em) * size / 2;
    return {
      word: id,
      x: OG.width / 2 + side * fromMiddle,
      y: baseline - ((word.ascent - word.descent) / 2) * size,
      scale: size / (word.em * sheet.cell.w),
    };
  };
  return [place(ids[0], -1), place(ids[1], 1)];
}

/** `aspect` is the height of the shown picture divided by its width. Under a museum painting stands a line, so it is smaller. */
export function ogLayout(aspect: number, script: Script, sheet: WordSheet, hers = true): OgLayout {
  const painting = placePainting(aspect, hers ? PAINTING_HEIGHT : STAND_IN_HEIGHT);
  const lines = RULED.reduce((sum, { pixels }) => sum + pixels, 0);
  const framed = { ...painting, left: painting.left - lines, width: painting.width + 2 * lines };
  const line = {
    left: Math.round((OG.width - sheet.notHers.width) / 2),
    top: painting.top + painting.height + lines + BELOW,
  };
  return { painting, names: placeNames(framed, script, sheet), line };
}
