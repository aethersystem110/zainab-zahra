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

/** The page that owns the text colour right now. */
export const pageOf = (ground: Ground): number => (ground.f >= 0.5 ? ground.to : ground.from);
