import { parseHex, toLab } from '../core/colour.ts';
import { detailFor } from '../core/compose.ts';
import { deckAt, depthOf, deckIsStill, restOf, tickDeck, type Deck } from '../core/deck.ts';
import { groundAt, groundIsStill, seenOf } from '../core/ground.ts';
import { approach, clamp, damp, settled, spring, type Spring } from '../core/math.ts';
import { withoutFarGuests, workAt } from '../core/sequence.ts';
import { followView } from '../core/zoom.ts';
import { dryOut } from '../render/trail.ts';
import { pan } from './actions.ts';
import { exchanged } from './exchange.ts';
import { pageIsDone, tickPage } from './page.ts';
import { NO_WAY, type AppState, type Intro, type Only, type Way } from './state.ts';

/** What the pictures say in this frame. */
export interface Supply {
  readonly has: (work: number) => boolean;
  readonly hasScan: (work: number) => boolean;
  /** The part of the painting that fills her name. */
  readonly hasLetters: (work: number) => boolean;
  /** The shapes of the letters. */
  readonly hasWords: boolean;
}

const GROW_SECONDS = 0.7;
const BRUSH_SECONDS = 1.45;
/**
 * So many seconds the opening waits for the first painting, which can also come out of its own dabs later, and for
 * her name, without which there is nothing to open on.
 */
const PATIENCE = { painting: 1.2, name: 6 } as const;
/** Somebody who already does something has seen enough: the rest of the opening is this many times as fast. */
const HURRY = 4;

/** How much an opened painting gives way before it goes back to its folio: to a push, and while a hand holds it. */
const GIVE = { pushed: 0.16, held: 0.5 } as const;
/** A thrown painting loses its speed within about this many seconds, and stops below this many pixels a second. */
const [RUN_OUT, SLOW] = [0.3, 14] as const;

const towards = (s: Spring, target: number, stiffness: number, dt: number, calm: boolean): Spring => {
  if (calm) return { x: target, v: 0 };
  const next = spring(s, target, stiffness, dt);
  return settled(next, target) ? { x: target, v: 0 } : next;
};

const mayRise = (supply: Supply, front: number, waited: number): boolean =>
  waited > PATIENCE.name ||
  (supply.hasWords && (waited > PATIENCE.painting || (supply.has(front) && supply.hasLetters(front))));

const tickIntro = ({ intro, mode, deck, ground, sequence }: AppState, supply: Supply, dt: number, passed: number): Intro => {
  if (intro.brush >= 1) return intro;
  const busy = mode !== 'deck' || restOf(deck) !== ground.from;
  const by = busy ? dt * HURRY : dt;
  const grow = approach(intro.grow, 1, 1 / GROW_SECONDS, by);
  const waited = intro.waited + passed;
  const go = intro.brush > 0 || (grow > 0.8 && (busy || mayRise(supply, workAt(sequence, ground.from), waited)));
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

/** Folios go to the side as long as the hand that sent them there; at rest nobody sees where the last one went. */
const tickAside = (state: AppState, dt: number): AppState => {
  if (deckIsStill(state.deck)) return state.aside === 0 && !state.sideways ? state : { ...state, sideways: false, aside: 0 };
  const wanted = Number(state.sideways);
  const near = damp(state.aside, wanted, 14, dt);
  return { ...state, aside: state.calm || Math.abs(near - wanted) < 0.002 ? wanted : near };
};

const tickDeckPart = (state: AppState, now: number, dt: number): AppState => {
  const moved = state.calm ? tickPage(tickCalmDeck(state, now, dt), dt) : tickMovingDeck(state, now, dt);
  return tickAside({ ...moved, sequence: withoutFarGuests(moved.sequence, moved.deck.pos.x, seenOf(moved.ground)) }, dt);
};

/** A new filter: the deck squares up, its cards are exchanged, and it fans out again. */
const tickFilter = (state: AppState, dt: number): AppState => {
  const squared = towards(state.squared, state.nextFilter ? 1 : 0, 15, dt, state.calm);
  return { ...(squared.x < 0.96 ? state : exchanged(state)), squared };
};

/** An enlarged painting that was thrown runs on, and stops at its edge. */
const tickGlide = (state: AppState, dt: number): AppState => {
  const { glide } = state;
  if (glide === NO_WAY) return state;
  const left = Math.exp(-dt / RUN_OUT);
  const next: Way = { x: glide.x * left, y: glide.y * left };
  return { ...pan(state, glide.x * dt, glide.y * dt), glide: Math.hypot(next.x, next.y) < SLOW ? NO_WAY : next };
};

/** Out of the hand, a painting that was pulled away goes back to where it belongs. */
const tickPulled = ({ pulled, gripped, calm }: AppState, dt: number): Way => {
  if (gripped || pulled === NO_WAY) return pulled;
  const next: Way = { x: damp(pulled.x, 0, 11, dt), y: damp(pulled.y, 0, 11, dt) };
  return calm || Math.hypot(next.x, next.y) < 0.2 ? NO_WAY : next;
};

const tickOpening = (state: AppState, dt: number): AppState => {
  const opened = state.mode === 'work';
  const started = state.intro.brush >= 1;
  const still = started && groundIsStill(state.ground, state.deck.pos.x);
  const away = !opened ? 0 : state.gripped ? state.away : approach(state.away, 0, 1.1, dt);
  const wanted = opened ? 1 - (state.calm ? 0 : GIVE[state.gripped ? 'held' : 'pushed'] * away) : 0;
  const hold = opened && !still && state.open.x < 0.8;
  return {
    ...state,
    open: hold ? state.open : towards(state.open, wanted, state.gripped ? 16 : 8.2, dt, state.calm),
    away,
    pulled: tickPulled(state, dt),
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

/** The folios that can be seen, and one more on each side. */
const slotsAround = ({ deck }: AppState): readonly number[] =>
  Array.from({ length: 9 }, (_, i) => Math.floor(deck.pos.x) - 1 + i);

/** From here on nobody sees the last strokes land. */
const FINE_ENOUGH = 0.06;

/** Finer strokes land on a folio as it comes nearer and slows down. */
const tickDetail = (state: AppState, supply: Supply, dt: number): AppState => {
  const { deck, detail, calm } = state;
  const next = slotsAround(state).map((slot): readonly [number, number] => {
    const ready = supply.has(workAt(state.sequence, slot));
    const want = calm && ready && slot === deck.pos.x ? 5 : detailFor(depthOf(deck, slot), deck.pos.v, ready, state.open.x);
    const was = detail.get(slot) ?? 1.1;
    const now = calm ? want : damp(was, want, want > was ? 4.4 : 12, dt);
    return [slot, Math.abs(now - want) < FINE_ENOUGH ? want : now];
  });
  return { ...state, detail: new Map(next) };
};

const WRITE_SECONDS = 0.6;
const FILL_SECONDS = 0.5;

/** Letters that arrive while someone is looking are written, and what fills them comes in softly. */
const tickName = (state: AppState, supply: Supply, dt: number): AppState => {
  const unseen = state.calm || state.intro.brush <= 0;
  const come = (from: number, isThere: boolean, seconds: number): number =>
    !isThere ? 0 : unseen ? 1 : approach(from, 1, 1 / seconds, dt);
  // a deck that races is folios away from the pages that still lie on the ground
  const slots = [...slotsAround(state), state.ground.from, state.ground.to];
  const filled = slots.map((slot): readonly [number, number] => {
    const isThere = supply.hasLetters(workAt(state.sequence, slot));
    return [slot, come(state.filled.get(slot) ?? Number(isThere), isThere, FILL_SECONDS)];
  });
  return { ...state, written: come(state.written, supply.hasWords, WRITE_SECONDS), filled: new Map(filled) };
};

const tickScan = (state: AppState, supply: Supply, dt: number): AppState => {
  const front = workAt(state.sequence, Math.round(state.deck.pos.x));
  const wanted = supply.hasScan(front) && state.open.x > 0.3 && Math.abs(state.deck.pos.v) < 0.5;
  return { ...state, scan: wanted ? approach(state.scan, 1, 3, dt) : 0 };
};

export const tick = (state: AppState, supply: Supply, now: number, dt: number): AppState => {
  // motion goes in small steps, however long a frame took; waiting is counted in real time
  const step = clamp(dt, 0.001, 0.034);
  const intro = tickIntro(state, supply, step, clamp(dt, 0, 0.25));
  const started: AppState = { ...state, intro };
  const moved = tickGlide(tickOpening(tickFilter(tickDeckPart(started, now, step), step), step), step);
  const touched = tickTouch(moved, now, step);
  const painted = tickName(tickScan(tickDetail(touched, supply, step), supply, step), supply, step);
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
  state.aside === 0 &&
  state.pulled === NO_WAY &&
  state.glide === NO_WAY &&
  pageIsDone(state) &&
  state.nextFilter === null &&
  state.scan === before.scan &&
  state.written === before.written &&
  same(state.filled, before.filled) &&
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
