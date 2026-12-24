import type { Work } from '../core/types.ts';
import type { Wish } from './store.ts';

/** Memory for pictures on the graphics card, in megabytes. */
export const roomFor = (handheld: boolean): number => (handheld ? 110 : 230);

/** What a picture takes there together with its smaller copies. */
export const megabytesOf = (width: number, height: number): number => (width * height * 4 * 1.34) / 1e6;

/** Letters are never larger than this, see scripts/lib/windows.ts. */
const LETTERS = megabytesOf(1100, 1100);

/** What each picture will take, known before it is there. */
export const weightsOf = (works: readonly Work[]) => ({ work, part }: Wish): number =>
  part === 'letters' ? LETTERS : megabytesOf(...works[work]![part === 'card' ? 'cardPixels' : 'fullPixels']);

/**
 * The wishes that can all be kept at once, the most urgent first. If more were loaded, they would
 * push each other out and be loaded again, for ever.
 */
export const thatFit = (
  wishes: readonly Wish[], weigh: (wish: Wish) => number, room: number,
): readonly Wish[] => {
  let taken = 0;
  return wishes.filter((wish, i) => {
    const weight = weigh(wish);
    if (i > 0 && taken + weight > room) return false;
    taken += weight;
    return true;
  });
};
