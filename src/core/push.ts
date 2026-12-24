import { coast, follow, type Deck } from './deck.ts';
import { clamp } from './math.ts';

/** After a pause this long the next step belongs to a new push. */
const PAUSE_MS = 150;
/** Speeds are measured over this time, because single steps are uneven. */
const WINDOW_MS = 55;
/** The fingers have left once the speed is below this share of the fastest, and still falling. */
const FADED = { ofFastest: 0.62, ofBefore: 0.88 } as const;
/** No pad goes on for longer than this with the speed it has when the fingers leave it. */
const LONGEST_MS = 420;
/** The speed has grown by this much and is worth hearing: the fingers are back. In pixels a millisecond. */
const BACK = { times: 1.5, speed: 0.15 } as const;
/** Below this share of its fastest speed a push is over, and what comes then is another one. */
const OVER = 0.36;

interface Step {
  readonly pixels: number;
  readonly at: number;
}

/**
 * One movement of the fingers on a trackpad. After they have left it, the pad goes on sending smaller and smaller
 * steps. A deck that listened to those would nearly stop and then set off again for the next folio.
 */
export interface Push {
  /** hand: the fingers move. gone: they have just left. echo: the pad alone is still sending. */
  readonly phase: 'hand' | 'gone' | 'echo';
  readonly way: number;
  readonly began: number;
  /** The whole folio the deck was on or going to when it began. */
  readonly from: number;
  /** How far it has gone, in pixels. */
  readonly far: number;
  /** How far it should go in the end, once it fades. More than that is the hand again. */
  readonly end: number;
  readonly steps: readonly Step[];
  readonly fastest: number;
  readonly slowest: number;
}

export const NO_PUSH: Push = {
  phase: 'hand', way: 0, began: -1e9, from: 0, far: 0, end: 0, steps: [], fastest: 0, slowest: Infinity,
};

/** Pixels a millisecond shortly before `until`. The time between the steps counts, not how many there are. */
const speedOf = (steps: readonly Step[], until: number): number => {
  const seen = steps.filter(({ at }) => at <= until && at > until - WINDOW_MS);
  const [first, last] = [seen[0], seen.at(-1)];
  if (!first || !last) return 0;
  const before = steps[steps.indexOf(first) - 1]?.at ?? first.at - 16;
  return seen.reduce((sum, { pixels }) => sum + pixels, 0) / Math.max(12, last.at - before);
};

const begun = (pixels: number, now: number, deck: Deck): Push => {
  const steps = [{ pixels: Math.abs(pixels), at: now }];
  return {
    ...NO_PUSH, way: Math.sign(pixels), began: now, from: Math.round(deck.target), far: Math.abs(pixels), steps,
    fastest: speedOf(steps, now),
  };
};

/** While the fingers are on the pad: has the push begun to fade, and how far would it go? */
const listening = (push: Push, now: number, speed: number): Push => {
  const fastest = Math.max(push.fastest, speed);
  const before = speedOf(push.steps, now - WINDOW_MS);
  if (speed > fastest * FADED.ofFastest || speed > before * FADED.ofBefore) return { ...push, phase: 'hand', fastest };
  const rest = speed * Math.min(LONGEST_MS, WINDOW_MS / Math.log(before / speed));
  return { ...push, phase: 'gone', fastest, slowest: speed, end: push.far + rest };
};

/** Adds one step of a trackpad to the push it belongs to, or begins a new push with it. */
export const pushOn = (push: Push, pixels: number, now: number, deck: Deck): Push => {
  const last = push.steps.at(-1);
  if (!last || now - last.at > PAUSE_MS || Math.sign(pixels) !== push.way) return begun(pixels, now, deck);
  const step = { pixels: clamp(Math.abs(pixels), 0, 240), at: now };
  const steps = [...push.steps.filter(({ at }) => at > now - 4 * WINDOW_MS), step];
  const next = { ...push, steps, far: push.far + step.pixels };
  const speed = speedOf(steps, now);
  if (push.phase === 'hand') return listening(next, now, speed);
  const back = speed > push.slowest * BACK.times && speed > BACK.speed;
  if (back && push.slowest < push.fastest * OVER) return begun(pixels, now, deck);
  if (back || next.far > push.end * 1.25 + 40) return { ...next, phase: 'hand', fastest: speed, slowest: Infinity };
  return { ...next, phase: 'echo', slowest: Math.min(push.slowest, speed) };
};

/** What the last step of a push does to the deck. */
export const pushed = (deck: Deck, { phase, from, way, far, end }: Push, now: number): Deck => {
  if (phase === 'hand') return follow(deck, from, way * far, now);
  return phase === 'gone' ? coast(deck, from, way * end) : deck;
};
