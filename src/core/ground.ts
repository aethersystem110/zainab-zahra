import { approach, clamp } from './math.ts';

/** The page colour on its way from one slot to another. */
export interface Ground {
  readonly from: number;
  readonly to: number;
  /** 0 = all of `from`, 1 = all of `to`. */
  readonly f: number;
}

/** A full change of colour never takes less than these seconds, so fast scrolling cannot flicker. */
export const SHORTEST = 0.36;

export const groundAt = (slot: number): Ground => ({ from: slot, to: slot, f: 0 });

const share = (from: number, to: number, pos: number): number =>
  from === to ? 0 : clamp((pos - from) / (to - from), 0, 1);

/** The next change goes towards the page the deck is heading for, even while the deck still swings the other way. */
const depart = (page: number, target: number): Ground => {
  const way = target - page;
  return { from: page, to: Math.abs(way) > 1.5 ? Math.round(target) : page + Math.sign(way), f: 0 };
};

/**
 * Follows the deck exactly while the hand is slow. When the deck races, whole pages are skipped:
 * one change of colour carries it from the page it left to the page it is heading for.
 */
export const tickGround = (ground: Ground, pos: number, target: number, dt: number): Ground => {
  const done = ground.f >= 1 ? ground.to : ground.f <= 0 ? ground.from : null;
  const g = done === null ? ground : depart(done, target);
  if (g.from === g.to) return g;
  // the deck will rest on a page this change skips: go to the nearer end, and set off again from there
  const skipped = Number.isInteger(target) && (target - g.from) * (target - g.to) < 0;
  const aim = skipped ? Math.round(g.f) : share(g.from, g.to, pos);
  return { ...g, f: approach(g.f, aim, 1 / SHORTEST, dt) };
};

export const groundIsStill = (ground: Ground, pos: number): boolean =>
  (ground.f <= 0 && ground.from === pos) || (ground.f >= 1 && ground.to === pos);

/**
 * How the strokes of a new page are thrown. The farther a place lies from the painting, the later they start there:
 * at `reach`, a share of the window's diagonal, after `spread` of the whole change. Beside each other they start up to
 * `scatter` apart, and each one takes `landing`. All this is squeezed into the first `done` of the movement it belongs
 * to, so that no slivers linger.
 */
export const FLOOD = { reach: 0.46, spread: 0.6, scatter: 0.13, landing: 0.17, done: 0.86 } as const;

/** At this share of the change a place that lies `beyond` the painting is covered by the strokes. */
export const coveredAt = (beyond: number, diagonal: number): number =>
  FLOOD.spread * clamp(beyond / (diagonal * FLOOD.reach), 0, 1) + (FLOOD.scatter + FLOOD.landing) / 2;

/** The slots whose pages can be seen on the ground. */
export const seenOf = ({ from, to, f }: Ground): readonly number[] =>
  f <= 0 ? [from] : f >= FLOOD.done ? [to] : [from, to];

/** The page a place belongs to that is covered at this share of the change. */
export const pageOf = (ground: Ground, when = 0.5): number => (ground.f >= when ? ground.to : ground.from);
