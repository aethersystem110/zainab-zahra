import { edgeOf, MOUNT, mountedAt, nameWidth, topLineOf, type Frame } from './layout.ts';
import type { Rect } from './math.ts';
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
  /** Its type size. */
  readonly em: number;
}

/** From left to right. */
export type Name = readonly [PlacedWord, PlacedWord];

/** From left to right: Urdu runs the other way, so Zainab stands on the right. */
export const wordsOf = (script: Script): readonly [WordId, WordId] =>
  script === 'latin' ? ['zainab', 'zahra'] : ['zahraUrdu', 'zainabUrdu'];

/** Space between the two words, in type sizes. */
const SPACE = { latin: 0.27, urdu: 0.1 } as const;

/** Nastaliq climbs, so it is high for its width. At this share of the width it looks as large as the Latin. */
const SHARE = { latin: 1, urdu: 0.72 } as const;

const widthOf = ({ width, em }: WordShape): number => width / em;

/**
 * Her name on one line at the upper right of the window, where it ends with the margin of the page. It stands still:
 * its place depends on the window and on nothing else, whatever lies in front and however often the script changes.
 */
export const nameAt = (sheet: WordSheet, script: Script, frame: Frame): Name => {
  const [left, right] = wordsOf(script).map((id) => sheet.words[id]) as [WordShape, WordShape];
  const em = (nameWidth(frame) * SHARE[script]) / (widthOf(left) + SPACE[script] + widthOf(right));
  const end = frame.vw - frame.safe.right - edgeOf(frame.vw);
  // both words share a baseline, and together they stand in the middle of the first line
  const [ascent, descent] = [Math.max(left.ascent, right.ascent), Math.max(left.descent, right.descent)];
  const baseline = topLineOf(frame) + ((ascent - descent) / 2) * em;
  const placed = (shape: WordShape, till: number): PlacedWord => {
    const [w, h] = [em / shape.em, (em * sheet.cell.h) / sheet.cell.w / shape.em];
    const [x, y] = [till - (widthOf(shape) * em) / 2, baseline - ((shape.ascent - shape.descent) / 2) * em];
    const around = (wide: number, high: number): Rect => ({ x: x - wide / 2, y: y - high / 2, w: wide, h: high });
    return { cell: shape.cell, rect: around(w, h), written: around(w * shape.width, h * shape.height), em };
  };
  return [placed(left, end - (widthOf(right) + SPACE[script]) * em), placed(right, end)];
};

/** What a finger hits when it means her name. */
const FINGER = 44;

/** The place of both words together, for the link that lies on top of them. */
export const placeOfName = (sheet: WordSheet, script: Script, frame: Frame): Rect => {
  const [a, b] = nameAt(sheet, script, frame).map(({ written }) => written) as [Rect, Rect];
  const y = Math.min(a.y, b.y);
  const h = Math.max(a.y + a.h, b.y + b.h) - y;
  const more = Math.max(0, FINGER - h);
  return { x: a.x, y: y - more / 2, w: b.x + b.w - a.x, h: h + more };
};

/**
 * How much the letters enlarge the painting that fills them: beside letters of this size, one of the upright sheets she
 * works on most is so many type sizes wide. The spots in each work.json are chosen for it.
 */
const SHEET_WIDTH = { latin: 5.325, urdu: 4.058 } as const;

/** How wide a painting is beside her name for this, in type sizes: one that lies is wider than one that stands. */
export const widthInLetters = (script: Script, frame: Frame, aspect: number): number =>
  (SHEET_WIDTH[script] * mountedAt(frame, aspect).w) / (frame.folio.w * MOUNT.w);
