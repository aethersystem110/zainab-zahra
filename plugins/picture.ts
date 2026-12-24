import type { Work } from '../src/core/types.ts';
import type { PageData } from './page-list.ts';

/** Puts a path from the data, such as "art/tiger-hunt/card.webp", below the base path. */
export const local = (base: string, path: string): string => base + path.replace(/^\//, '');

export const absolute = (url: string, path: string): string => new URL(path.replace(/^\//, ''), url).href;

/** Enough digits for a tenth of a pixel on the widest screen. */
const tidy = (value: number): number => Math.round(value * 1e4) / 1e4;

export const aspectOf = (work: Work): number => tidy(work.aspect);

/**
 * How letters.webp lies behind her name: its width and height in widths of the painting, and the two spots
 * that belong in the middle of a word, in shares of the file. The half for the left word is the upper one.
 */
export const letterStyle = ({ letters: { zoom, left, right } }: Work): string =>
  [
    `--wide:${tidy(left.w * zoom)}`,
    `--high:${tidy(2 * left.h * zoom)}`,
    `--left-x:${tidy(left.u)}`,
    `--left-y:${tidy(left.v / 2)}`,
    `--right-x:${tidy(right.u)}`,
    `--right-y:${tidy((1 + right.v) / 2)}`,
  ].join(';');

/** A small detail of a painting can have so few pixels that the card already holds all of them. */
export const isLargerThanCard = ({ fullPixels, cardPixels }: Work): boolean => fullPixels[0] > cardPixels[0];

export interface Choice {
  readonly srcset: string;
  readonly sizes: string;
}

/**
 * Lets the browser choose between the card and the full scan for the picture at the top of a work page.
 * The sizes follow fallback.css, but phones are told less than the real width on purpose: at their size
 * the card is sharp, and the full scan is many times heavier.
 */
export const choiceOf = (work: Work, { base }: PageData): Choice | null => {
  if (!isLargerThanCard(work)) return null;
  const { card, full } = work.files;
  return {
    srcset: `${local(base, card)} ${work.cardPixels[0]}w, ${local(base, full)} ${work.fullPixels[0]}w`,
    sizes: `(max-width: 899px) 33vw, min(56vw, calc(90vh / ${aspectOf(work)}))`,
  };
};
