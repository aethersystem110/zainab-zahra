import { mod } from './math.ts';

/** A work that lies where another one is at home. */
interface Guest {
  readonly slot: number;
  readonly work: number;
}

/** Which work lies in which slot of the endless deck. */
export interface Sequence {
  /** Indices of the works in the current filter, in deck order. */
  readonly set: readonly number[];
  readonly anchorSlot: number;
  readonly anchorIndex: number;
  /** Works from before the filter was changed. They stay as long as somebody sees them or their pages. */
  readonly guests: readonly Guest[];
}

export const sequenceOf = (set: readonly number[], slot = 0, index = 0): Sequence => {
  if (set.length === 0) throw new Error('A deck needs at least one work.');
  return { set, anchorSlot: slot, anchorIndex: index, guests: [] };
};

const guestAt = (seq: Sequence, slot: number): Guest | undefined => seq.guests.find((guest) => guest.slot === slot);

export const workAt = (seq: Sequence, slot: number): number =>
  guestAt(seq, slot)?.work ?? seq.set[mod(seq.anchorIndex + slot - seq.anchorSlot, seq.set.length)]!;

/**
 * Exchanges the works of the deck. In the slots that somebody `seen` nothing changes, a work that is not at home there
 * stays as a guest. If the deck would rest on one that is not part of the new set, it goes on to the slot after all of
 * those, which holds the first work of the set that comes after it.
 */
export const refilter = (
  seq: Sequence,
  set: readonly number[],
  rest: number,
  seen: readonly number[] = [rest],
): { readonly seq: Sequence; readonly front: number } => {
  const work = workAt(seq, rest);
  const index = set.indexOf(work);
  const front = index >= 0 || !seen.includes(rest) ? rest : Math.max(...seen) + 1;
  const base = sequenceOf(set, front, index >= 0 ? index : Math.max(0, set.findIndex((w) => w > work)));
  const guests = seen.map((slot) => ({ slot, work: workAt(seq, slot) })).filter((g) => workAt(base, g.slot) !== g.work);
  return { seq: { ...base, guests }, front };
};

/** The slot nearest to `from` that holds this work, or null when the filter leaves it out. */
export const slotOf = (seq: Sequence, work: number, from: number): number | null => {
  const index = seq.set.indexOf(work);
  if (index < 0) return null;
  const n = seq.set.length;
  const first = seq.anchorSlot + index - seq.anchorIndex;
  const forward = from + mod(first - from, n);
  // where a guest lies, the work that is at home there comes a whole round later or earlier
  const rounds = seq.guests.length + 1;
  const slots = Array.from({ length: 2 * rounds + 1 }, (_, i) => forward + (i - rounds) * n);
  const free = slots.filter((slot) => !guestAt(seq, slot));
  return free.reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a));
};

/**
 * Guests leave for good once nobody sees them: they have gone out below, or only the strip of a folio is left of them.
 * pages: the slots whose pages lie on the ground.
 */
export const withoutFarGuests = (seq: Sequence, pos: number, pages: readonly number[]): Sequence => {
  if (seq.guests.length === 0) return seq;
  const guests = seq.guests.filter(({ slot }) => pages.includes(slot) || (slot - pos > -1.4 && slot - pos < 0.97));
  return guests.length === seq.guests.length ? seq : { ...seq, guests };
};

/** How many folios may show behind the front one without showing the same work twice. */
export const depthLimit = (seq: Sequence): number => Math.max(1, Math.min(6, seq.set.length - 2));
