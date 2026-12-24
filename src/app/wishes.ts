import { workAt } from '../core/sequence.ts';
import type { Part, Wish } from '../render/store.ts';
import type { AppState } from './state.ts';

/** Which pictures are needed around the front folio, the most urgent first. */
const NEARBY: readonly (readonly [number, Part])[] = [
  [0, 'card'], [0, 'letters'], [1, 'card'], [1, 'letters'], [2, 'card'], [-1, 'card'], [3, 'card'],
  [-1, 'letters'], [2, 'letters'], [4, 'card'], [5, 'card'], [6, 'card'],
];

export const wishesOf = (state: AppState): readonly Wish[] => {
  const front = Math.round(state.deck.pos.x);
  const list = NEARBY.map(([offset, part]) => ({ work: workAt(state.sequence, front + offset), part }));
  const close = state.mode === 'work' || state.lensOn;
  const scan: readonly Wish[] = close ? [{ work: workAt(state.sequence, front), part: 'full' }] : [];
  const all = [...list.slice(0, 2), ...scan, ...list.slice(2)];
  return all.filter((w, i) => all.findIndex((x) => x.work === w.work && x.part === w.part) === i);
};
