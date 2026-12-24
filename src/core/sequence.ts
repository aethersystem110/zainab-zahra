import { mod } from './math.ts';

/** Which work lies in which slot of the endless deck. */
export interface Sequence {
  /** Indices of the works in the current filter, in deck order. */
  readonly set: readonly number[];
  readonly anchorSlot: number;
  readonly anchorIndex: number;
  /** A work from the previous filter that stays in front until the deck moves on. */
  readonly guest: { readonly slot: number; readonly work: number } | null;
}

export const sequenceOf = (set: readonly number[], slot = 0, index = 0): Sequence => {
  if (set.length === 0) throw new Error('A deck needs at least one work.');
  return { set, anchorSlot: slot, anchorIndex: index, guest: null };
};

export const workAt = (seq: Sequence, slot: number): number =>
  seq.guest?.slot === slot
    ? seq.guest.work
    : seq.set[mod(seq.anchorIndex + slot - seq.anchorSlot, seq.set.length)]!;

/**
 * Changes the works behind the front folio. If the front one is not part of the new set it stays
 * as a guest, and the next slot holds the first work of the set that comes after it.
 */
export const refilter = (
  seq: Sequence,
  set: readonly number[],
  frontSlot: number,
): { readonly seq: Sequence; readonly front: number } => {
  const work = workAt(seq, frontSlot);
  const index = set.indexOf(work);
  if (index >= 0) return { seq: sequenceOf(set, frontSlot, index), front: frontSlot };
  const next = Math.max(0, set.findIndex((w) => w > work));
  const base = sequenceOf(set, frontSlot + 1, next);
  return { seq: { ...base, guest: { slot: frontSlot, work } }, front: frontSlot + 1 };
};

/** The slot nearest to `from` that holds this work, or null when the filter leaves it out. */
export const slotOf = (seq: Sequence, work: number, from: number): number | null => {
  const index = seq.set.indexOf(work);
  if (index < 0) return null;
  const n = seq.set.length;
  const first = seq.anchorSlot + index - seq.anchorIndex;
  const forward = from + mod(first - from, n);
  // where a guest lies, its own work comes a whole round later
  const free = [forward, forward - n, forward + n].filter((slot) => slot !== seq.guest?.slot);
  return free.reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a));
};

/** A guest leaves for good once it is out of sight. */
export const withoutFarGuest = (seq: Sequence, pos: number): Sequence => {
  if (!seq.guest) return seq;
  const depth = seq.guest.slot - pos;
  return depth < -1.4 || depth > 6.5 ? { ...seq, guest: null } : seq;
};

/** How many folios may show behind the front one without showing the same work twice. */
export const depthLimit = (seq: Sequence): number => Math.max(1, Math.min(6, seq.set.length - 2));
