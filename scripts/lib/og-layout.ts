/** Where everything goes in the 1200 x 630 picture for shared links. */
import type { Colours, Script } from '../../src/core/types.ts';
import type { Rect, Size } from './windows.ts';
import type { Word, WordId, WordSheet } from './words.ts';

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

interface Pair {
  readonly left: WordId;
  readonly right: WordId;
  /** How much of the space beside the painting the wider word fills. */
  readonly fill: number;
}

const PAIRS: Readonly<Record<Script, Pair>> = {
  latin: { left: 'zainab', right: 'zahra', fill: 0.88 },
  // Urdu reads from right to left, so her first name stands on the right.
  urdu: { left: 'zahraUrdu', right: 'zainabUrdu', fill: 0.88 },
};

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

function placeNames(room: number, script: Script, sheet: WordSheet): readonly [NamePlace, NamePlace] {
  const { left, right, fill } = PAIRS[script];
  const pair = [sheet.words[left], sheet.words[right]] as const;
  const size = (room * fill) / Math.max(...pair.map(({ width, em }) => width / em));
  // Both words share a baseline; together they are centred beside the painting.
  const ascent = Math.max(...pair.map((word) => word.ascent));
  const descent = Math.max(...pair.map((word) => word.descent));
  const baseline = OG.height / 2 + ((ascent - descent) / 2) * size;
  const place = (id: WordId, word: Word, x: number): NamePlace => ({
    word: id,
    x,
    y: baseline - ((word.ascent - word.descent) / 2) * size,
    scale: size / (word.em * sheet.cell.w),
  });
  return [place(left, pair[0], room / 2), place(right, pair[1], OG.width - room / 2)];
}

/** `aspect` is the height of the shown picture divided by its width. */
export function ogLayout(aspect: number, script: Script, sheet: WordSheet): OgLayout {
  const painting = placePainting(aspect);
  const lines = RULED.reduce((sum, { pixels }) => sum + pixels, 0);
  return { painting, names: placeNames(painting.left - lines, script, sheet) };
}
