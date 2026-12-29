import { isLargerThanCard } from '../core/cards.ts';
import { workAt } from '../core/sequence.ts';
import type { Part, Wish } from '../render/store.ts';
import type { AppState } from './state.ts';

/** slot: counted from the front folio. */
type Asked = readonly [slot: number, part: Part, turn: number];

/** Which pictures are needed around the front folio, the most urgent first. */
const AT_THE_DECK: readonly Asked[] = [[0, 'card', 0], [0, 'letters', 0], [0, 'full', 1], [1, 'card', 1]];
/** Whoever comes closer wants to see brush marks, so the scan comes before the painting inside the letters of her name. */
const COME_CLOSER: readonly Asked[] = [[0, 'card', 0], [0, 'full', 1], [1, 'card', 1], [0, 'letters', 2]];
const NEARBY: readonly Asked[] = [
  [1, 'letters', 2], [2, 'card', 2], [-1, 'card', 2], [3, 'card', 2],
  [-1, 'letters', 2], [2, 'letters', 2], [4, 'card', 2], [5, 'card', 2], [6, 'card', 2],
];

export const wishesOf = ({ deck, ground, sequence, mode, near, works }: AppState): readonly Wish[] => {
  const front = Math.round(deck.pos.x);
  const isClose = mode === 'work' || near;
  // a scan that has no more pixels than the card would only be loaded twice
  const useful = (work: number, part: Part): boolean => part !== 'full' || (isClose && isLargerThanCard(works[work]!));
  // a deck that races is folios away from the pages that still lie on the ground
  const pages = [ground.to, ground.from].map((slot): Asked => [slot - front, 'letters', 2]);
  const all = [...(mode === 'work' ? COME_CLOSER : AT_THE_DECK), ...pages, ...NEARBY]
    .map(([slot, part, turn]): Wish => ({ work: workAt(sequence, front + slot), part, turn }))
    .filter(({ work, part }) => useful(work, part));
  return all.filter((w, i) => all.findIndex((x) => x.work === w.work && x.part === w.part) === i);
};
