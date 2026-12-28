import { captionRoom, cornerWidth, edgeOf, lineOf, roomsOf, stackOf, type Frame } from './layout.ts';
import { clamp, lerp, lerpRect, smoothstep, type Rect } from './math.ts';
import type { Script } from './types.ts';

export interface WordShape {
  readonly cell: readonly [number, number];
  /** Extent of the written word as a share of its cell. */
  readonly width: number;
  readonly height: number;
  /** Above and below the baseline, in type sizes. */
  readonly ascent: number;
  readonly descent: number;
  /** Type size as a share of the cell's width. */
  readonly em: number;
}
export type WordId = 'zainab' | 'zahra' | 'zainabUrdu' | 'zahraUrdu';
export interface WordSheet {
  readonly cell: { readonly w: number; readonly h: number; readonly spread: number };
  readonly words: Readonly<Record<WordId, WordShape>>;
}

export interface PlacedWord {
  readonly cell: readonly [number, number];
  /** The word's whole cell on the screen. */
  readonly rect: Rect;
  /** The part of it that is written on. */
  readonly written: Rect;
}

export type Name = readonly [PlacedWord, PlacedWord];

/** Urdu runs from right to left, so Zainab stands on the right of the painting. */
export const wordsOf = (script: Script): readonly [WordId, WordId] =>
  script === 'latin' ? ['zainab', 'zahra'] : ['zahraUrdu', 'zainabUrdu'];

/** The order from top to bottom, in windows where the words stand above and below the painting. */
const downwards = (script: Script): readonly [WordId, WordId] =>
  script === 'latin' ? ['zainab', 'zahra'] : ['zainabUrdu', 'zahraUrdu'];

const orderIn = (script: Script, { stacked }: Frame): readonly [WordId, WordId] =>
  stacked ? downwards(script) : wordsOf(script);

/** A word with its size at a type size of 1. */
interface Sized {
  readonly shape: WordShape;
  readonly w: number;
  readonly h: number;
}

const sized = (sheet: WordSheet, id: WordId): Sized => {
  const shape = sheet.words[id];
  return { shape, w: shape.width / shape.em, h: (shape.height * sheet.cell.h) / sheet.cell.w / shape.em };
};

const pairOf = (sheet: WordSheet, [one, other]: readonly [WordId, WordId]): readonly [Sized, Sized] =>
  [sized(sheet, one), sized(sheet, other)];

/** A word around its middle. */
const placed = ({ shape }: Sized, sheet: WordSheet, cx: number, cy: number, em: number): PlacedWord => {
  const w = em / shape.em;
  const h = (w * sheet.cell.h) / sheet.cell.w;
  const around = (wide: number, high: number): Rect => ({ x: cx - wide / 2, y: cy - high / 2, w: wide, h: high });
  return { cell: shape.cell, rect: around(w, h), written: around(w * shape.width, h * shape.height) };
};

/** How far the middle of a word lies above its baseline, in type sizes. */
const rise = ({ shape }: Sized): number => (shape.ascent - shape.descent) / 2;

/** Between each word and the painting, in units of its ruled lines: the painting is the space between her two names. */
export const GAP = 22;

/**
 * Type sizes as shares of the window: her name is quiet, the paintings are what one comes for. Urdu letters are small
 * for their type size, so it gets more. In a stacked window the width counts, in a wide one the height.
 */
const SIZE = { latin: { wide: 0.112, stacked: 0.178 }, urdu: { wide: 0.147, stacked: 0.2 } } as const;

/** In pixels. Only in windows that hardly anybody has there is less room than for this. */
const SMALLEST = 8;

/** One word on each side of what lies in front. The painting stands between them and covers nothing of them. */
const beside = (sheet: WordSheet, script: Script, frame: Frame, front: Rect): Name => {
  const { vw, vh, safe } = frame;
  const [left, right] = wordsOf(script);
  const [l, r] = pairOf(sheet, [left, right]);
  const urdu = script === 'urdu';
  const gap = GAP * lineOf(frame);
  const room = front.x - gap - edgeOf(vw) - Math.max(safe.left, safe.right);
  // a low painting hangs in the middle, but its place begins where all of them do
  const [top, floor] = [Math.min(front.y, frame.folio.y) + 0.012 * vh, vh - captionRoom(frame)];
  const tallest = Math.max(l.h, r.h);
  const em = Math.max(SMALLEST, Math.min(vh * SIZE[script].wide, room / l.w, room / r.w, (floor - top) / tallest));
  const half = (tallest * em) / 2;
  const middle = clamp(front.y + front.h / 2, top + half, floor - half);
  // Latin words share a baseline; Urdu words are balanced around the same height
  const y = (word: Sized): number => (urdu ? middle : middle + (rise(l) - rise(word)) * em);
  return [
    placed(l, sheet, front.x - gap - (l.w * em) / 2, y(l), em),
    placed(r, sheet, front.x + front.w + gap + (r.w * em) / 2, y(r), em),
  ];
};

/** One word above the pile, the other right under the painting, both of one size. */
const aboveAndBelow = (sheet: WordSheet, script: Script, frame: Frame, front: Rect): Name => {
  const { word, lower, gap } = stackOf(frame);
  const [a, b] = pairOf(sheet, downwards(script));
  const fit = ({ w, h }: Sized, room: Rect): number => Math.min(room.w / w, room.h / h);
  const em = Math.min(SIZE[script].stacked * frame.vw, fit(a, word), fit(b, lower));
  return [
    placed(a, sheet, frame.vw / 2, word.y + word.h / 2, em),
    placed(b, sheet, frame.vw / 2, front.y + front.h + gap + (b.h * em) / 2, em),
  ];
};

/** Her name beside what lies in front, or above and below it: a painting with its ruled lines, or the text about her. */
export const nameAt = (sheet: WordSheet, script: Script, frame: Frame, front: Rect): Name =>
  frame.stacked ? aboveAndBelow(sheet, script, frame, front) : beside(sheet, script, frame, front);

/** Space between two words on one line, in type sizes. */
const SPACE = { latin: 0.27, urdu: 0.1 } as const;

/** While a painting is opened her name stands small in the upper left corner, in the order of `nameAt`. */
export const nameInCorner = (sheet: WordSheet, script: Script, frame: Frame): Name => {
  const { vw, stacked, low, safe } = frame;
  const words = pairOf(sheet, orderIn(script, frame));
  const edge = edgeOf(vw) + safe.left;
  const above = edgeOf(vw) * 0.72 + safe.top;
  const room = stacked ? vw - edge - edgeOf(vw) - safe.right - 84 : roomsOf(frame).left * 0.97 - edge - 20;
  if (script === 'latin' && !stacked) {
    const [first, second] = words;
    const em = Math.min(clamp(vw * 0.104, 96, 190), room) / first.w;
    const line = (low ? 0.82 : 0.86) * em;
    const y = above + (first.h * em) / 2;
    return [
      placed(first, sheet, edge + (first.w * em) / 2, y, em),
      placed(second, sheet, edge + (second.w * em) / 2, y + line + (rise(first) - rise(second)) * em, em),
    ];
  }
  // on one line, whichever way the script runs
  const inOrder = stacked && script === 'urdu' ? ([words[1], words[0]] as const) : words;
  const space = SPACE[script];
  const wide = inOrder[0].w + space + inOrder[1].w;
  const tall = Math.max(inOrder[0].h, inOrder[1].h);
  const most = stacked ? Math.max(215, cornerWidth(vw)) : cornerWidth(vw);
  const em = Math.min(most / wide, room / wide, (stacked ? 44 : 92) / tall);
  const middle = stacked ? 29 + safe.top : above + (tall * em) / 2;
  const baseline = middle + ((Math.max(...inOrder.map((w) => w.shape.ascent)) - Math.max(...inOrder.map((w) => w.shape.descent))) / 2) * em;
  const at = (word: Sized, from: number): PlacedWord =>
    placed(word, sheet, edge + (from + word.w / 2) * em, baseline - rise(word) * em, em);
  const [left, right] = [at(inOrder[0], 0), at(inOrder[1], inOrder[0].w + space)];
  return inOrder[0] === words[0] ? [left, right] : [right, left];
};

const between = (a: PlacedWord, b: PlacedWord, share: number): PlacedWord => ({
  cell: a.cell,
  rect: lerpRect(a.rect, b.rect, share),
  written: lerpRect(a.written, b.written, share),
});

const lowered = ({ cell, rect, written }: PlacedWord, by: number): PlacedWord =>
  ({ cell, rect: { ...rect, y: rect.y + by }, written: { ...written, y: written.y + by } });

/** Horizontal space between two words. Negative where one is above the other. */
const gapOf = ([a, b]: readonly [PlacedWord, PlacedWord]): number =>
  Math.max(b.written.x - a.written.x - a.written.w, a.written.x - b.written.x - b.written.w);

/**
 * Her name on its way between its place at the deck, 0, and the corner, 1. The first word goes ahead. Where the
 * second one would run into it, it swerves and goes around below.
 */
export const placeWords = (sheet: WordSheet, script: Script, frame: Frame, front: Rect, corner = 0): Name => {
  if (corner <= 0) return nameAt(sheet, script, frame, front);
  const small = nameInCorner(sheet, script, frame);
  if (corner >= 1) return small;
  const large = nameAt(sheet, script, frame, front);
  const first = between(large[0], small[0], 1 - (1 - corner) ** 1.6);
  const second = between(large[1], small[1], corner);
  // it begins to swerve this far from the other word, and in the corner no farther than they stand apart there
  const near = lerp(Math.min(second.written.w * 0.4, Math.max(0, gapOf(large))), Math.max(0, gapOf(small)), corner);
  const inTheWay = near > 0 ? 1 - smoothstep(0, near, gapOf([first, second])) : Number(gapOf([first, second]) < 0);
  const below = first.written.y + first.written.h + 0.12 * second.written.h - second.written.y;
  return [first, lowered(second, Math.max(0, below) * inTheWay)];
};

/** What a finger hits when it means the name in the corner. */
const FINGER = 44;

/** The place of both words in the corner together, for the link that lies on top of them. */
export const cornerPlace = (sheet: WordSheet, script: Script, frame: Frame): Rect => {
  const [a, b] = nameInCorner(sheet, script, frame).map(({ written }) => written) as [Rect, Rect];
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  const w = Math.max(a.x + a.w, b.x + b.w) - x;
  const h = Math.max(a.y + a.h, b.y + b.h) - y;
  const more = Math.max(0, FINGER - h);
  return { x, y: y - more / 2, w, h: h + more };
};

/** Which half of letters.webp fills the first and the second placed word: 0 = left, 1 = right. */
export const halvesFor = (script: Script, frame: Frame): readonly [number, number] =>
  frame.stacked && script === 'urdu' ? [1, 0] : [0, 1];
