/** Which pixels of painting.jpg go into which picture. */
import type { Box, LetterWindow, Point } from '../../src/core/types.ts';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Whole pixels, counted from the top left. */
export interface Rect extends Size {
  readonly left: number;
  readonly top: number;
}

/** A word may be this many times as wide and as high as the painting is drawn wide. */
const REACH_WIDTH = 3;
const REACH_HEIGHT = 1.5;
/** Longest side in pixels of one word's half of letters.webp. */
const HALF_LONGEST = 1100;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Enough digits for a tenth of a pixel, without the noise of floating point. */
export const tidy = (value: number): number => Math.round(value * 1e5) / 1e5;

export function shownRect(painting: Size, crop: Box = [0, 0, 1, 1]): Rect {
  const left = Math.round(crop[0] * painting.width);
  const top = Math.round(crop[1] * painting.height);
  return {
    left,
    top,
    width: Math.round(crop[2] * painting.width) - left,
    height: Math.round(crop[3] * painting.height) - top,
  };
}

/** The size with the longest side brought down to a limit, never up. */
export function fitInside(size: Size, longest: number): Size {
  const scale = Math.min(1, longest / Math.max(size.width, size.height));
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/** The detail behind one word: around the spot, moved back inside the painting at its edges. */
export function letterRect(painting: Size, shownWidth: number, spot: Point, zoom: number): Rect {
  const width = Math.min(painting.width, Math.round((REACH_WIDTH / zoom) * shownWidth));
  const height = Math.min(painting.height, Math.round((REACH_HEIGHT / zoom) * shownWidth));
  return {
    left: clamp(Math.round(spot[0] * painting.width - width / 2), 0, painting.width - width),
    top: clamp(Math.round(spot[1] * painting.height - height / 2), 0, painting.height - height),
    width,
    height,
  };
}

/** The same detail as the browser needs it: where the spot is, and the size in shown widths. */
export function letterWindow(painting: Size, shownWidth: number, spot: Point, rect: Rect): LetterWindow {
  return {
    u: tidy((spot[0] * painting.width - rect.left) / rect.width),
    v: tidy((spot[1] * painting.height - rect.top) / rect.height),
    w: tidy(rect.width / shownWidth),
    h: tidy(rect.height / shownWidth),
  };
}

/**
 * Pixels of one half of letters.webp. WebP stores colour for blocks of two by two pixels; with an even height
 * no block lies across the seam, so the colours of one word cannot leak into the other.
 */
export function halfPixels(rect: Size): Size {
  const { width, height } = fitInside(rect, HALF_LONGEST);
  return { width, height: Math.max(2, height - (height % 2)) };
}
