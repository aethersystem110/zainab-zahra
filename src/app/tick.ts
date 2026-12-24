import { detailFor } from '../core/compose.ts';
import { deckAt, depthOf, deckIsStill, goTo, restOf, tickDeck, type Deck } from '../core/deck.ts';
import { groundIsStill, tickGround } from '../core/ground.ts';
import { approach, clamp, damp, settled, spring, type Spring } from '../core/math.ts';
import { refilter, withoutFarGuest, workAt } from '../core/sequence.ts';
import { followView } from '../core/zoom.ts';
import { dryOut } from '../render/trail.ts';
import { setOf, type AppState, type Intro } from './state.ts';

/** What the pictures say in this frame. */
export interface Supply {
  readonly has: (work: number) => boolean;
  readonly hasScan: (work: number) => boolean;
  /** Her name and the first painting are there, the curtain may rise. */
  readonly readyToStart: boolean;
}

const GROW_SECONDS = 0.7;
const BRUSH_SECONDS = 1.45;
/** The opening never waits longer than this many seconds for a slow connection. */
const PATIENCE = 6;

/** How much an opened painting gives way before it goes back to its folio. */
const GIVE = 0.16;

const towards = (s: Spring, target: number, stiffness: number, dt: number, calm: boolean): Spring => {
  if (calm) return { x: target, v: 0 };
  const next = spring(s, target, stiffness, dt);
  return settled(next, target) ? { x: target, v: 0 } : next;
};

const tickIntro = (intro: Intro, ready: boolean, dt: number, passed: number): Intro => {
  if (intro.brush >= 1) return intro;
  const grow = approach(intro.grow, 1, 1 / GROW_SECONDS, dt);
  const waited = intro.waited + passed;
  const go = intro.brush > 0 || (grow > 0.8 && (ready || waited > PATIENCE));
  return { grow, waited, brush: go ? approach(intro.brush, 1, 1 / BRUSH_SECONDS, dt) : 0 };
};

/** For visitors who want less motion a folio is turned at once, however slowly they scroll. */
const calmDeck = (moved: Deck): Deck => {
  const { target, direction, lastInput } = moved;
  return moved.held ? moved : { ...deckAt(restOf(moved)), target, direction, lastInput };
};

const tickDeckPart = (state: AppState, now: number, dt: number): AppState => {
  const moved = tickDeck(state.deck, now, dt);
  const deck = state.calm ? calmDeck(moved) : moved;
  const ground = state.calm
    ? { from: Math.round(deck.pos.x), to: Math.round(deck.pos.x), f: 0 }
    : tickGround(state.ground, deck.pos.x, deck.target, dt);
  return { ...state, deck, ground, sequence: withoutFarGuest(state.sequence, deck.pos.x) };
};

/** A new filter: the deck squares up, its cards are exchanged, and it fans out again. */
const tickFilter = (state: AppState, dt: number): AppState => {
  const squared = towards(state.squared, state.nextFilter ? 1 : 0, 15, dt, state.calm);
  if (!state.nextFilter || squared.x < 0.96) return { ...state, squared };
  const front = Math.round(state.deck.pos.x);
  const swapped = refilter(state.sequence, setOf(state.works, state.nextFilter), front);
  return {
    ...state,
    squared,
    filter: state.nextFilter,
    nextFilter: null,
    sequence: swapped.seq,
    deck: swapped.front === front ? state.deck : goTo(state.deck, swapped.front),
    detail: new Map([...state.detail].filter(([slot]) => slot <= front)),
  };
};

const tickOpening = (state: AppState, dt: number): AppState => {
  const opened = state.mode === 'work';
  const still = groundIsStill(state.ground, state.deck.pos.x);
  const away = opened ? approach(state.away, 0, 1.1, dt) : 0;
  const wanted = opened ? 1 - (state.calm ? 0 : GIVE * away) : 0;
  const hold = opened && !still && state.open.x < 0.8;
  const open = hold ? state.open : towards(state.open, wanted, 8.2, dt, state.calm);
  const closed = open.x === 0 && state.mode !== 'work';
  return {
    ...state,
    open,
    away,
    turned: towards(state.turned, state.mode === 'about' ? 1 : 0, 6.4, dt, state.calm),
    life: towards(state.life, state.lifeSize ? 1 : 0, 9, dt, state.calm),
    view: state.calm ? state.viewTarget : followView(state.view, state.viewTarget, dt),
    tint: closed ? null : state.tint,
  };
};

const tickTouch = (state: AppState, dt: number): AppState => {
  const near = (from: number, to: number, rate: number): number => {
    const next = damp(from, to, rate, dt);
    return state.calm || Math.abs(next - to) < 0.0006 ? to : next;
  };
  const { lift, liftSlot, lens } = state;
  const same = lift && lift.slot === liftSlot;
  const amount = near(lift?.amount ?? 0, same || (!lift && liftSlot !== null) ? 1 : 0, 16);
  const next = lift ?? (liftSlot === null ? null : { slot: liftSlot, amount: 0 });
  return {
    ...state,
    lift: next && (amount > 0 || same) ? { slot: next.slot, amount } : null,
    tilt: [near(state.tilt[0], state.tiltTarget[0], 9), near(state.tilt[1], state.tiltTarget[1], 9)],
    lens: { ...lens, amount: near(lens.amount, state.lensOn ? 1 : 0, state.lensOn ? 7 : 4) },
    only: {
      hex: state.onlyHex ?? state.only.hex,
      amount: near(state.only.amount, state.onlyHex ? 1 : 0, 10),
    },
  };
};

const tickWash = (state: AppState, dt: number): AppState => {
  if (!state.wash) return state;
  const f = state.calm ? 1 : approach(state.wash.f, 1, 1 / 0.75, dt);
  return { ...state, wash: f >= 1 ? null : { ...state.wash, f } };
};

/** Finer strokes land on a folio as it comes nearer and slows down. */
const tickDetail = (state: AppState, supply: Supply, dt: number): AppState => {
  const { deck, detail, calm } = state;
  const k = Math.floor(deck.pos.x);
  const slots = Array.from({ length: 9 }, (_, i) => k - 1 + i);
  const next = slots.map((slot): readonly [number, number] => {
    const ready = supply.has(workAt(state.sequence, slot));
    const want = calm && ready && slot === deck.pos.x ? 5 : detailFor(depthOf(deck, slot), deck.pos.v, ready, state.open.x);
    const was = detail.get(slot) ?? 1.1;
    const now = calm ? want : damp(was, want, want > was ? 4.4 : 12, dt);
    return [slot, Math.abs(now - want) < 0.004 ? want : now];
  });
  return { ...state, detail: new Map(next) };
};

const tickScan = (state: AppState, supply: Supply, dt: number): AppState => {
  const front = workAt(state.sequence, Math.round(state.deck.pos.x));
  const wanted = supply.hasScan(front) && state.open.x > 0.3 && Math.abs(state.deck.pos.v) < 0.5;
  return { ...state, scan: wanted ? approach(state.scan, 1, 3, dt) : 0 };
};

export const tick = (state: AppState, supply: Supply, now: number, dt: number): AppState => {
  // motion goes in small steps, however long a frame took; waiting is counted in real time
  const step = clamp(dt, 0.001, 0.034);
  const intro = tickIntro(state.intro, supply.readyToStart, step, clamp(dt, 0, 0.25));
  const started: AppState = { ...state, intro };
  const moved = tickOpening(tickFilter(tickDeckPart(started, now, step), step), step);
  const touched = tickWash(tickTouch(moved, step), step);
  const painted = tickScan(tickDetail(touched, supply, step), supply, step);
  return { ...painted, trail: dryOut(painted.trail, now / 1000) };
};

const atRest = (s: Spring): boolean => s.v === 0 && (s.x === 0 || s.x === 1);

/** True when another frame would look exactly like this one. */
export const isStill = (state: AppState, before: AppState): boolean =>
  state.intro.brush >= 1 &&
  deckIsStill(state.deck) &&
  groundIsStill(state.ground, state.deck.pos.x) &&
  [state.open, state.turned, state.squared, state.life].every(atRest) &&
  state.view === state.viewTarget &&
  state.lifeShift === before.lifeShift &&
  state.trail.strokes.length === 0 &&
  state.away === 0 &&
  state.wash === null &&
  state.nextFilter === null &&
  state.scan === before.scan &&
  state.only.amount === before.only.amount &&
  state.lens.amount === before.lens.amount &&
  state.lens.u === before.lens.u &&
  state.lens.v === before.lens.v &&
  state.lift?.amount === before.lift?.amount &&
  state.tilt[0] === before.tilt[0] &&
  state.tilt[1] === before.tilt[1] &&
  [...state.detail].every(([slot, level]) => before.detail.get(slot) === level);
