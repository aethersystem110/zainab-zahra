/** Where everything goes in the 1200 x 630 picture for shared links. */
import { TUCK, wordsOf } from '../../src/core/name.ts';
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

const PAINTING_HEIGHT = 470;
/** A wide painting gets lower rather than taking the room of the words. */
const PAINTING_WIDTH = 440;

/** From the edge of the picture to the first letter. */
const MARGIN = 34;
/** The words are not higher than this share of the picture. */
const TALLEST = 0.62;
/** From the frame to the line that says whose the painting is. */
const BELOW = 21;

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

function placePainting(aspect: number): Rect {
  const width = even(Math.min(PAINTING_WIDTH, PAINTING_HEIGHT / aspect));
  const height = Math.min(PAINTING_HEIGHT, even(width * aspect));
  return { left: (OG.width - width) / 2, top: (OG.height - height) / 2, width, height };
}

/** The words reach from the margins to a little way behind the painting, as on the site. */
function placeNames({ left, width }: Rect, script: Script, sheet: WordSheet): readonly [NamePlace, NamePlace] {
  const ids = wordsOf(script);
  const line = width / 330;
  const sizeOf = (id: WordId): number => {
    const { width: wide, height: high, em } = sheet.words[id];
    const tall = (high * sheet.cell.h) / (sheet.cell.w * em);
    return Math.min(((left - MARGIN + TUCK[id] * line) * em) / wide, (OG.height * TALLEST) / tall);
  };
  const size = Math.min(...ids.map(sizeOf));
  // Both words share a baseline; together they are centred beside the painting.
  const [ascent, descent] = [Math.max(...ids.map((id) => sheet.words[id].ascent)), Math.max(...ids.map((id) => sheet.words[id].descent))];
  const baseline = OG.height / 2 + ((ascent - descent) / 2) * size;
  const place = (id: WordId, side: -1 | 1): NamePlace => {
    const word = sheet.words[id];
    const fromMiddle = OG.width / 2 - left - TUCK[id] * line + (word.width / word.em) * size / 2;
    return {
      word: id,
      x: OG.width / 2 + side * fromMiddle,
      y: baseline - ((word.ascent - word.descent) / 2) * size,
      scale: size / (word.em * sheet.cell.w),
    };
  };
  return [place(ids[0], -1), place(ids[1], 1)];
}

/** `aspect` is the height of the shown picture divided by its width. */
export function ogLayout(aspect: number, script: Script, sheet: WordSheet): OgLayout {
  const painting = placePainting(aspect);
  const lines = RULED.reduce((sum, { pixels }) => sum + pixels, 0);
  const framed = { ...painting, left: painting.left - lines, width: painting.width + 2 * lines };
  const line = {
    left: Math.round((OG.width - sheet.notHers.width) / 2),
    top: painting.top + painting.height + lines + BELOW,
  };
  return { painting, names: placeNames(framed, script, sheet), line };
}
