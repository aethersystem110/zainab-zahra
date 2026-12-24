import { parseHex, toLab } from '../core/colour.ts';
import { detailFor } from '../core/compose.ts';
import { deckAt, depthOf, deckIsStill, goTo, restOf, tickDeck, type Deck } from '../core/deck.ts';
import { groundAt, groundIsStill } from '../core/ground.ts';
import { approach, clamp, damp, settled, spring, type Spring } from '../core/math.ts';
import { refilter, withoutFarGuest, workAt } from '../core/sequence.ts';
import { followView } from '../core/zoom.ts';
import { dryOut } from '../render/trail.ts';
import { pageIsDone, tickPage } from './page.ts';
import { setOf, type AppState, type Intro, type Only } from './state.ts';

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
/** Somebody who already does something has seen enough: the rest of the opening is this many times as fast. */
const HURRY = 4;

/** How much an opened painting gives way before it goes back to its folio. */
const GIVE = 0.16;

const towards = (s: Spring, target: number, stiffness: number, dt: number, calm: boolean): Spring => {
  if (calm) return { x: target, v: 0 };
  const next = spring(s, target, stiffness, dt);
  return settled(next, target) ? { x: target, v: 0 } : next;
};

const tickIntro = ({ intro, mode, deck, ground }: AppState, ready: boolean, dt: number, passed: number): Intro => {
  if (intro.brush >= 1) return intro;
  const busy = mode !== 'deck' || restOf(deck) !== ground.from;
  const by = busy ? dt * HURRY : dt;
  const grow = approach(intro.grow, 1, 1 / GROW_SECONDS, by);
  const waited = intro.waited + passed;
  const go = intro.brush > 0 || (grow > 0.8 && (ready || busy || waited > PATIENCE));
  return { grow, waited, brush: go ? approach(intro.brush, 1, 1 / BRUSH_SECONDS, by) : 0 };
};

/** Without any motion in between, whole paintings that follow each other faster than this would flash. */
const CALM_MS = 400;

/** For visitors who want less motion a folio is turned at once, however slowly they scroll. */
const calmDeck = (moved: Deck, before: Deck, turnedAt: number, now: number): Deck => {
  if (moved.held) return moved;
  const rest = restOf(moved);
  const tooSoon = Number.isInteger(before.pos.x) && rest !== before.pos.x && now - turnedAt < CALM_MS;
  if (tooSoon) return { ...moved, pos: before.pos, tails: before.tails };
  const { target, direction, lastInput } = moved;
  return { ...deckAt(rest), target, direction, lastInput };
};

const tickCalmDeck = (state: AppState, now: number, dt: number): AppState => {
  const deck = calmDeck(tickDeck(state.deck, now, dt), state.deck, state.calmTurn, now);
  const turned = !deck.held && deck.pos.x !== state.deck.pos.x;
  return { ...state, deck, ground: groundAt(Math.round(deck.pos.x)), calmTurn: turned ? now : state.calmTurn };
};

/** So close to its place, a painting that was clicked on its way need not arrive before it opens. */
const ARRIVED = { deck: 0.03, page: 0.86 } as const;

const nearlyThere = ({ deck, ground }: AppState): boolean =>
  Math.abs(deck.pos.x - deck.target) < ARRIVED.deck &&
  ((ground.from === deck.target && ground.f <= 0) || (ground.to === deck.target && ground.f > ARRIVED.page));

const tickMovingDeck = (state: AppState, now: number, dt: number): AppState => {
  const awaited = state.mode === 'work' && state.open.x < 0.02;
  const moved = tickPage({ ...state, deck: tickDeck(state.deck, now, dt, awaited) }, dt);
  const { target } = moved.deck;
  return awaited && nearlyThere(moved) ? { ...moved, deck: deckAt(target), ground: groundAt(target) } : moved;
};

const tickDeckPart = (state: AppState, now: number, dt: number): AppState => {
  const moved = state.calm ? tickPage(tickCalmDeck(state, now, dt), dt) : tickMovingDeck(state, now, dt);
  return { ...moved, sequence: withoutFarGuest(moved.sequence, moved.deck.pos.x) };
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
  const started = state.intro.brush >= 1;
  const still = started && groundIsStill(state.ground, state.deck.pos.x);
  const away = opened ? approach(state.away, 0, 1.1, dt) : 0;
  const wanted = opened ? 1 - (state.calm ? 0 : GIVE * away) : 0;
  const hold = opened && !still && state.open.x < 0.8;
  return {
    ...state,
    open: hold ? state.open : towards(state.open, wanted, 8.2, dt, state.calm),
    away,
    turned: towards(state.turned, state.mode === 'about' && started ? 1 : 0, 6.4, dt, state.calm),
    life: towards(state.life, state.lifeSize ? 1 : 0, 9, dt, state.calm),
    view: state.calm ? state.viewTarget : followView(state.view, state.viewTarget, dt),
  };
};

type Near = (from: number, to: number, rate: number) => number;

/** The folio under the pointer comes up quickly, and those it has left sink slowly: a sweep is a wave in the pile. */
const tickLifts = ({ lifts, liftSlot }: AppState, near: Near): ReadonlyMap<number, number> => {
  if (liftSlot === null && lifts.size === 0) return lifts;
  const slots = new Set([...lifts.keys(), ...(liftSlot === null ? [] : [liftSlot])]);
  const moved = [...slots].map((slot): readonly [number, number] =>
    [slot, slot === liftSlot ? near(lifts.get(slot) ?? 0, 1, 18) : near(lifts.get(slot) ?? 0, 0, 8)]);
  return new Map(moved.filter(([, amount]) => amount > 0));
};

/** A pointer that passes over the dabs asks for nothing; one that rests on a dab does. */
const REST_MS = 110;

const tickOnly = ({ only, onlyHex }: AppState, near: Near, now: number): Only => {
  const since = onlyHex === only.asked ? only.since : now;
  const rested = onlyHex !== null && now - since >= REST_MS;
  const kept = onlyHex === null ? null : rested ? onlyHex : only.kept;
  const amount = near(only.amount, kept ? 1 : 0, 10);
  const aim = kept ? toLab(parseHex(kept)) : only.lab;
  // what is hardly there yet has nowhere to come from
  const from = only.amount > 0.02 ? only.lab : aim;
  const lab: Only['lab'] = from && aim ? [near(from[0], aim[0], 9), near(from[1], aim[1], 9), near(from[2], aim[2], 9)] : null;
  return { asked: onlyHex, since, kept, lab, amount };
};

const tickTouch = (state: AppState, now: number, dt: number): AppState => {
  const near: Near = (from, to, rate) => {
    const next = damp(from, to, rate, dt);
    return state.calm || Math.abs(next - to) < 0.0006 ? to : next;
  };
  const { lens } = state;
  return {
    ...state,
    lifts: tickLifts(state, near),
    tilt: [near(state.tilt[0], state.tiltTarget[0], 9), near(state.tilt[1], state.tiltTarget[1], 9)],
    lens: { ...lens, amount: near(lens.amount, state.lensOn ? 1 : 0, state.lensOn ? 7 : 4) },
    only: tickOnly(state, near, now),
  };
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
  const intro = tickIntro(state, supply.readyToStart, step, clamp(dt, 0, 0.25));
  const started: AppState = { ...state, intro };
  const moved = tickOpening(tickFilter(tickDeckPart(started, now, step), step), step);
  const touched = tickTouch(moved, now, step);
  const painted = tickScan(tickDetail(touched, supply, step), supply, step);
  return { ...painted, trail: dryOut(painted.trail, now / 1000) };
};

const atRest = (s: Spring): boolean => s.v === 0 && (s.x === 0 || s.x === 1);

const same = (one: ReadonlyMap<number, number>, other: ReadonlyMap<number, number>): boolean =>
  one === other || (one.size === other.size && [...one].every(([slot, value]) => other.get(slot) === value));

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
  pageIsDone(state) &&
  state.nextFilter === null &&
  state.scan === before.scan &&
  state.only.kept === state.onlyHex &&
  state.only.amount === before.only.amount &&
  String(state.only.lab) === String(before.only.lab) &&
  state.lens.amount === before.lens.amount &&
  state.lens.u === before.lens.u &&
  state.lens.v === before.lens.v &&
  same(state.lifts, before.lifts) &&
  state.tilt[0] === before.tilt[0] &&
  state.tilt[1] === before.tilt[1] &&
  [...state.detail].every(([slot, level]) => before.detail.get(slot) === level);
