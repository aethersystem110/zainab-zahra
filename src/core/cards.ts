import type { Work } from './types.ts';

/**
 * From this many real pixels across its shorter side, a screen shows more of a painting in the deck than the small
 * card has. Nearly all phones and ordinary laptops have fewer. The head of each page makes the same choice.
 */
export const FINE_FROM = 1300;

/** The works with the card this screen needs: the small one has half the bytes and a bit more than half the pixels. */
export const cardsFor = (works: readonly Work[], shorterSide: number): readonly Work[] =>
  shorterSide >= FINE_FROM
    ? works
    : works.map((work) => ({ ...work, files: { ...work.files, card: work.files.small }, cardPixels: work.smallPixels }));

/** A small detail of a painting can have so few pixels that the card already holds all of them. */
export const isLargerThanCard = ({ fullPixels, cardPixels }: Work): boolean => fullPixels[0] > cardPixels[0];
