import { clamp, damp, lerp, settled, spring, type Spring } from './math.ts';

/** How many followers trail the front folio, so that the deck moves one folio after the other. */
const TAILS = 6;
/** Wheel or trackpad distance for one folio. */
const PIXELS_PER_FOLIO = 220;
/** The deck never runs further ahead of the eye than this. */
const REACH = 4;
/** After this pause a scroll gesture is over and the deck comes to rest on a whole folio. */
const PAUSE_MS = 110;
/** A gesture must cover this share of a folio to turn it. */
const NUDGE = 0.12;

export interface Deck {
  /** Where the hand has pushed the deck. Whole numbers are folios at rest. */
  readonly target: number;
  readonly pos: Spring;
  /** Followers for the folios behind the front one. */
  readonly tails: readonly number[];
  readonly direction: number;
  readonly lastInput: number;
  readonly held: boolean;
}

export const deckAt = (slot: number): Deck => ({
  target: slot,
  pos: { x: slot, v: 0 },
  tails: Array.from({ length: TAILS }, () => slot),
  direction: 0,
  lastInput: -1e9,
  held: false,
});

const aimed = (deck: Deck, target: number, now: number): Deck => ({
  ...deck,
  target: clamp(target, deck.pos.x - REACH, deck.pos.x + REACH),
  direction: Math.sign(target - deck.target) || deck.direction,
  lastInput: now,
});

/** One click of a mouse wheel, one key press: exactly one folio. */
export const turn = (deck: Deck, folios: number, now: number): Deck => ({
  ...aimed(deck, restOf(deck) + folios, now),
  lastInput: -1e9,
});

/** The further one of two places, seen in the direction of `way`. */
const further = (a: number, b: number, way: number): number => (way < 0 ? Math.min(a, b) : Math.max(a, b));

/** A trackpad has been pushed this far, in pixels, since the deck was on the folio `from`. It never pulls the deck back. */
export const follow = (deck: Deck, from: number, pixels: number, now: number): Deck =>
  aimed(deck, further(deck.target, from + pixels / PIXELS_PER_FOLIO, Math.sign(pixels)), now);

export const goTo = (deck: Deck, slot: number): Deck => ({
  ...deck,
  target: slot,
  direction: Math.sign(slot - deck.target),
  lastInput: -1e9,
  held: false,
});

export const hold = (deck: Deck, now: number): Deck => ({ ...deck, held: true, lastInput: now });
export const drag = (deck: Deck, target: number, now: number): Deck => ({ ...aimed(deck, target, now), held: true });

/** Lets go. speed is in folios a second and carries a flick on to the next folio. */
export const release = (deck: Deck, speed: number, now: number): Deck => ({
  ...aimed(deck, deck.target + clamp(speed * 0.12, -1.4, 1.4), now),
  held: false,
  lastInput: -1e9,
});

/** The fingers have left the trackpad: on to the whole folio where their push will end, and at least one. */
export const coast = (deck: Deck, from: number, pixels: number): Deck => {
  const [way, folios] = [Math.sign(pixels), Math.abs(pixels) / PIXELS_PER_FOLIO];
  const goal = from + (folios < NUDGE ? 0 : way * Math.max(1, Math.round(folios)));
  const behind = Number.isInteger(deck.target) ? further(goal, deck.target, way) : goal;
  return goTo(deck, clamp(behind, Math.ceil(deck.pos.x - REACH), Math.floor(deck.pos.x + REACH)));
};

/** The whole folio on which the deck will come to rest. */
export const restOf = (deck: Deck): number => {
  const { target, direction } = deck;
  if (Number.isInteger(target)) return target;
  if (direction > 0) return Math.ceil(target - NUDGE);
  if (direction < 0) return Math.floor(target + NUDGE);
  return Math.round(target);
};

/** How firmly the deck is pulled to its place: gently by itself, and tightly when a hand or a click is waiting. */
const PULL = { gentle: 8.6, tight: 26 } as const;

export const tickDeck = (deck: Deck, now: number, dt: number, awaited = false): Deck => {
  const resting = !deck.held && now - deck.lastInput > PAUSE_MS;
  const target = resting ? restOf(deck) : deck.target;
  const moved = spring(deck.pos, target, deck.held || awaited ? PULL.tight : PULL.gentle, dt);
  const pos = resting && settled(moved, target) ? { x: target, v: 0 } : moved;
  let ahead = pos.x;
  const tails = deck.tails.map((tail) => {
    const next = damp(tail, ahead, 30, dt);
    ahead = Math.abs(next - ahead) < 0.0004 ? ahead : next;
    return ahead;
  });
  return { ...deck, target, pos, tails };
};

export const deckIsStill = (deck: Deck): boolean =>
  !deck.held &&
  Number.isInteger(deck.target) &&
  deck.pos.x === deck.target &&
  deck.pos.v === 0 &&
  deck.tails.every((t) => t === deck.target);

/** Depth of a folio: 0 in front, 1 the next one behind. The deeper, the later it follows. */
export const depthOf = (deck: Deck, slot: number): number => {
  const rank = clamp(slot - deck.pos.x, 0, TAILS);
  const at = (i: number): number => (i <= 0 ? deck.pos.x : deck.tails[Math.min(i, TAILS) - 1]!);
  const low = Math.floor(rank);
  return slot - lerp(at(low), at(low + 1), rank - low);
};

interface WheelLike {
  readonly deltaY: number;
  readonly deltaMode: number;
  readonly wheelDeltaY?: number;
}

/** Tells one click of a notched mouse wheel from the stream of small steps a trackpad sends. */
export const isNotch = (event: WheelLike, sinceLastMs: number): boolean => {
  if (event.deltaMode !== 0) return true;
  const size = Math.abs(event.deltaY);
  if (size < 90) return false;
  const whole = Number.isInteger(event.deltaY) && Math.abs(event.wheelDeltaY ?? 1) % 120 === 0;
  return whole || sinceLastMs > 60;
};
