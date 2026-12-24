import { inkFor, parseHex, toHex } from '../core/colour.ts';
import { deckAt, drag, goTo, hold, release, restOf, scrollBy, turn } from '../core/deck.ts';
import { groundAt } from '../core/ground.ts';
import { openedPicture, type Frame } from '../core/layout.ts';
import { clamp } from '../core/math.ts';
import { sequenceOf, slotOf, workAt } from '../core/sequence.ts';
import type { Colours, Work } from '../core/types.ts';
import { FIT, maxZoom, panBy, zoomAt, type Bounds } from '../core/zoom.ts';
import { EMPTY_TRAIL } from '../render/trail.ts';
import { coloursAt, lifeRectOf } from './scene.ts';
import { INTRO_DONE, setOf, type AppState, type Filter } from './state.ts';

export const frontSlot = (state: AppState): number => restOf(state.deck);
export const frontWork = (state: AppState): number => workAt(state.sequence, frontSlot(state));
export const workInFront = (state: AppState): Work => state.works[frontWork(state)]!;

/**
 * The deck listens unless a painting is just opening or its back is turned to us. A painting that was
 * pushed away must be back on its folio first, or the rest of that push would turn the deck as well.
 */
const deckListens = (state: AppState, back = 0.06): boolean => {
  if (state.mode === 'about' || state.turned.x > 0.04) return false;
  return state.mode === 'work' ? state.open.x > 0.8 : state.open.x < back;
};

const CENTRED = { x: 0, y: 0 } as const;

/** What belongs to one painting only is put away before the next one comes. */
const putAway = (state: AppState): AppState => ({
  ...state,
  away: 0,
  viewTarget: FIT,
  lifeSize: false,
  lifeShift: CENTRED,
  onlyHex: null,
  wash: null,
  lensOn: false,
  liftSlot: null,
  trail: EMPTY_TRAIL,
});

/** Real size stays on from one painting to the next, so that they can be compared. */
export const step = (state: AppState, folios: number, now: number): AppState => {
  if (!deckListens(state, 0.5)) return state;
  const next = { ...putAway(state), deck: turn(state.deck, folios, now) };
  return { ...next, lifeSize: state.lifeSize && Boolean(workInFront(next).size) };
};

export const scroll = (state: AppState, pixels: number, now: number): AppState =>
  deckListens(state) ? { ...putAway(state), deck: scrollBy(state.deck, pixels, now) } : state;

export const grab = (state: AppState, now: number): AppState =>
  deckListens(state) ? { ...putAway(state), deck: hold(state.deck, now) } : state;

export const pull = (state: AppState, target: number, now: number): AppState =>
  state.deck.held ? { ...state, deck: drag(state.deck, target, now) } : state;

export const letGo = (state: AppState, speed: number, now: number): AppState =>
  state.deck.held ? { ...state, deck: release(state.deck, speed, now) } : state;

/** The finger's way for one folio, so that the front folio sticks to it. */
export const dragLength = (frame: Frame): number => 0.88 * (frame.vh - frame.folio.y);

export const bringForward = (state: AppState, slot: number): AppState =>
  deckListens(state) ? { ...putAway(state), deck: goTo(state.deck, slot) } : state;

export const openFront = (state: AppState): AppState => {
  const rest = restOf(state.deck);
  const nearlyThere = Math.abs(state.deck.pos.x - rest) < 0.03;
  const settledState = nearlyThere ? { ...state, deck: deckAt(rest), ground: groundAt(rest) } : state;
  return { ...putAway(settledState), mode: 'work', intro: INTRO_DONE, nextFilter: null };
};

export const close = (state: AppState): AppState =>
  state.mode === 'deck'
    ? state
    : { ...putAway(state), mode: 'deck', deck: goTo(state.deck, restOf(state.deck)) };

export const showAbout = (state: AppState): AppState => ({
  ...putAway(state),
  mode: 'about',
  intro: INTRO_DONE,
  nextFilter: null,
  deck: goTo(state.deck, restOf(state.deck)),
});

/** Puts a work in front, whatever the filter says. Near ones are turned to, far ones are just there. */
export const goToWork = (state: AppState, work: number): AppState => {
  const here = frontSlot(state);
  if (frontWork(state) === work) return state;
  const inSet = slotOf(state.sequence, work, here);
  const base = { ...state, nextFilter: null, ...(inSet === null ? { filter: 'all' as const, tint: null } : {}) };
  const sequence = inSet === null ? sequenceOf(setOf(state.works, 'all'), here, work) : state.sequence;
  const slot = inSet ?? here;
  const near = inSet !== null && Math.abs(slot - here) <= 3;
  const deck = near ? goTo(state.deck, slot) : deckAt(slot);
  return { ...putAway(base), sequence, deck, ground: near ? state.ground : groundAt(slot), detail: near ? state.detail : new Map() };
};

export const pickFilter = (state: AppState, filter: Filter): AppState => {
  if (setOf(state.works, filter).length === 0) return state;
  const closed = state.mode === 'deck' ? state : close(state);
  return filter === state.filter && !state.nextFilter ? closed : { ...putAway(closed), nextFilter: filter };
};

export const boundsOf = (state: AppState): Bounds => {
  const work = workInFront(state);
  const rect = openedPicture(work.aspect, state.frame);
  return { rect, vw: state.frame.vw, vh: state.frame.vh, max: maxZoom(work.fullPixels[0], rect.w) };
};

const canZoom = (state: AppState): boolean => state.mode === 'work' && state.open.x > 0.8 && !state.lifeSize;

/** Closer or farther. A whole painting that is pushed away far enough goes back to its folio. */
export const zoom = (state: AppState, factor: number, x: number, y: number): AppState => {
  if (!canZoom(state)) return state;
  if (state.viewTarget.zoom <= 1.0001 && factor < 1) {
    const away = state.away - Math.log(factor) * 1.1;
    return away >= 1 ? close(state) : { ...state, away };
  }
  return { ...state, away: 0, onlyHex: null, viewTarget: zoomAt(state.viewTarget, factor, x, y, boundsOf(state)) };
};

export const showWhole = (state: AppState): AppState => ({ ...state, viewTarget: FIT, lifeSize: false });

/** Room to push a painting that is larger than the window, and none when it fits. */
const slack = (size: number, room: number): number => Math.max(0, (size - room) / 2 + (size > room ? 24 : 0));

const shiftLifeSize = (state: AppState, dx: number, dy: number): AppState => {
  const { vw, vh } = state.frame;
  const rect = lifeRectOf({ ...state, lifeShift: CENTRED }, frontWork(state));
  if (!rect) return state;
  const [sx, sy] = [slack(rect.w, vw), slack(rect.h, vh)];
  const lifeShift = {
    x: clamp(state.lifeShift.x + dx, -sx, sx),
    y: clamp(state.lifeShift.y + dy, -sy, sy),
  };
  return { ...state, lifeShift };
};

/** True when dragging moves the painting itself and not the deck. */
export const canPan = (state: AppState): boolean => {
  if (state.mode !== 'work') return false;
  if (!state.lifeSize) return state.viewTarget.zoom > 1;
  const rect = lifeRectOf(state, frontWork(state));
  return Boolean(rect && (rect.w > state.frame.vw || rect.h > state.frame.vh));
};

/** Follows the finger or the held mouse without delay. */
export const pan = (state: AppState, dx: number, dy: number): AppState => {
  if (state.lifeSize) return shiftLifeSize(state, dx, dy);
  if (!canZoom(state) || state.viewTarget.zoom <= 1) return state;
  const viewTarget = panBy(state.viewTarget, dx, dy, boundsOf(state));
  const still = Math.abs(Math.log(state.view.zoom / viewTarget.zoom)) < 0.02;
  return { ...state, viewTarget, view: still ? viewTarget : state.view };
};

export const isolate = (state: AppState, hex: string | null): AppState =>
  state.onlyHex === hex ? state : { ...state, onlyHex: hex };

/** One of the painting's colours becomes the page. Null gives the page its own colour back. */
export const paintPage = (state: AppState, hex: string | null): AppState => {
  const slot = frontSlot(state);
  const own = workInFront(state).colours;
  const from = coloursAt(state, slot);
  const to: Colours = hex ? { ...own, page: hex, ink: toHex(inkFor(parseHex(hex))) } : own;
  if (from.page === to.page) return state;
  return { ...state, wash: { from, to, f: 0 }, tint: hex ? { slot, colours: to } : null };
};

export const setLifeSize = (state: AppState, on: boolean): AppState => ({
  ...state,
  lifeSize: on && Boolean(workInFront(state).size),
  lifeShift: CENTRED,
  viewTarget: FIT,
  onlyHex: null,
});

export const calibrate = (state: AppState, pixelsPerMm: number): AppState =>
  shiftLifeSize({ ...state, pixelsPerMm }, 0, 0);

export const resize = (state: AppState, frame: Frame): AppState =>
  shiftLifeSize({ ...state, frame, view: FIT, viewTarget: FIT, trail: EMPTY_TRAIL }, 0, 0);
