import { inkFor, parseHex, toHex } from '../core/colour.ts';
import { deckIsStill, drag, goTo, hold, release, restOf, turn } from '../core/deck.ts';
import { openedPicture, wayOut, type Frame, type Piece } from '../core/layout.ts';
import { clamp } from '../core/math.ts';
import { pushed, type Push } from '../core/push.ts';
import { slotOf, workAt } from '../core/sequence.ts';
import type { Colours, Work } from '../core/types.ts';
import { AIR, carriedOver, FIT, maxZoom, panBy, zoomAt, type Bounds } from '../core/zoom.ts';
import { EMPTY_TRAIL } from '../render/trail.ts';
import { exchanged } from './exchange.ts';
import { wishedAt } from './page.ts';
import { lifeRectOf } from './scene.ts';
import { NO_WAY, setOf, type AppState, type Filter, type Way } from './state.ts';

export const frontSlot = (state: AppState): number => restOf(state.deck);
export const frontWork = (state: AppState): number => workAt(state.sequence, frontSlot(state));
export const workInFront = (state: AppState): Work => state.works[frontWork(state)]!;
export const pieceInFront = (state: AppState): Piece => state.pieces[frontWork(state)]!;

/**
 * The deck listens unless a painting is just opening or its back is turned to us. A painting that is half way
 * back on its folio is far enough. samePush: the painting was pushed away by clicks of the wheel that still go on;
 * the rest of those must not turn the deck as well.
 */
const deckListens = (state: AppState, samePush = false): boolean => {
  const back = samePush ? 0.06 : 0.5;
  if (state.mode === 'about' || state.turned.x > back) return false;
  return state.mode === 'work' ? state.open.x > 0.8 : state.open.x < back;
};

/** What belongs to one painting only is put away before the next one comes. */
const putAway = (state: AppState): AppState => ({
  ...state,
  away: 0,
  gripped: false,
  glide: NO_WAY,
  viewTarget: FIT,
  lifeSize: false,
  lifeShift: NO_WAY,
  onlyHex: null,
  lensOn: false,
  liftSlot: null,
  trail: EMPTY_TRAIL,
});

/** Real size stays on from one painting to the next, so that they can be compared. */
export const step = (state: AppState, folios: number, now: number, samePush = false): AppState => {
  if (!deckListens(state, samePush)) return state;
  const ready = exchanged(state);
  const next = { ...putAway(ready), deck: turn(ready.deck, folios, now) };
  return { ...next, lifeSize: state.lifeSize && Boolean(workInFront(next).size) };
};

/** One step of a push on a trackpad. */
export const scroll = (state: AppState, push: Push, now: number): AppState => {
  if (push.phase === 'echo' || !deckListens(state)) return state;
  const ready = exchanged(state);
  return { ...putAway(ready), deck: pushed(ready.deck, push, now) };
};

/** A hand takes the deck, to turn it up and down or sideways. */
export const grab = (state: AppState, now: number, sideways = false): AppState => {
  if (!deckListens(state)) return state;
  const ready = exchanged(state);
  // at rest nobody sees where the last folio went, so the next one can go another way at once
  const aside = deckIsStill(ready.deck) ? Number(sideways) : ready.aside;
  return { ...putAway(ready), sideways, aside, deck: hold(ready.deck, now) };
};

export const pull = (state: AppState, target: number, now: number): AppState =>
  state.deck.held ? { ...state, deck: drag(state.deck, target, now) } : state;

export const letGo = (state: AppState, speed: number, now: number): AppState =>
  state.deck.held ? { ...state, deck: release(state.deck, speed, now) } : state;

/** The way of the hand for one folio, so that what lies in front sticks to it. */
export const dragLength = (state: AppState, sideways: boolean): number => {
  const { frame, mode } = state;
  if (!sideways) return 0.88 * (frame.vh - frame.folio.y);
  if (mode === 'work') return wayOut(boundsOf(state).rect);
  return frame.stacked ? wayOut(frame.folio) : frame.vw * 0.62;
};

export const bringForward = (state: AppState, slot: number): AppState =>
  deckListens(state) ? { ...putAway(state), deck: goTo(state.deck, slot) } : state;

export const openFront = (state: AppState): AppState => ({
  ...putAway(state),
  mode: 'work',
  nextFilter: null,
  deck: goTo(state.deck, frontSlot(state)),
});

/** Back to the deck. A page that wears a colour from the palette gets its own one back. */
export const close = (state: AppState): AppState =>
  state.mode === 'deck' ? state : { ...putAway(state), mode: 'deck', tint: null, deck: goTo(state.deck, frontSlot(state)) };

export const showAbout = (state: AppState): AppState => ({
  ...putAway(state),
  mode: 'about',
  nextFilter: null,
  tint: null,
  deck: goTo(state.deck, frontSlot(state)),
  turnedSlot: frontSlot(state),
});

/** Puts a work in front, whatever the filter says. */
export const goToWork = (state: AppState, work: number): AppState => {
  if (frontWork(state) === work) return state;
  const here = frontSlot(state);
  const known = slotOf(state.sequence, work, here);
  const ready = known === null ? exchanged({ ...state, nextFilter: 'all' }) : { ...state, nextFilter: null };
  return { ...putAway(ready), deck: goTo(state.deck, known ?? slotOf(ready.sequence, work, here) ?? here) };
};

export const pickFilter = (state: AppState, filter: Filter): AppState => {
  if (setOf(state.works, filter).length === 0) return state;
  const closed = state.mode === 'deck' ? state : close(state);
  return filter === state.filter && !state.nextFilter ? closed : { ...putAway(closed), nextFilter: filter };
};

export const boundsOf = (state: AppState): Bounds => {
  const rect = openedPicture(pieceInFront(state), state.frame);
  return { rect, vw: state.frame.vw, vh: state.frame.vh, max: maxZoom(workInFront(state).fullPixels[0], rect.w) };
};

const canZoom = (state: AppState): boolean =>
  state.mode === 'work' && !state.lifeSize && (state.open.x > 0.8 || state.away > 0);

/** Closer or farther. A whole painting that is pushed away far enough goes back to its folio. */
export const zoom = (state: AppState, factor: number, x: number, y: number): AppState => {
  if (!canZoom(state)) return state;
  if (state.viewTarget.zoom <= 1.0001 && factor < 1) {
    const away = state.away - Math.log(factor) * 1.1;
    return away >= 1 ? close(state) : { ...state, away };
  }
  return { ...state, away: 0, onlyHex: null, viewTarget: zoomAt(state.viewTarget, factor, x, y, boundsOf(state)) };
};

/** Two fingers that come together push a whole painting this much, and this much is enough to put it back. */
const [SQUEEZE, ENOUGH] = [1.6, 0.5] as const;

/** Two fingers spread or come together. As long as they hold a whole painting it stays as far away as they have it. */
export const pinch = (state: AppState, factor: number, x: number, y: number): AppState => {
  if (!canZoom(state)) return state;
  const whole = state.viewTarget.zoom <= 1.0001 && (factor < 1 || state.away > 0);
  if (!whole) return zoom(state, factor, x, y);
  const away = state.away - Math.log(factor) * SQUEEZE;
  return away >= 1 ? close(state) : { ...state, away: Math.max(0, away), gripped: true };
};

/** One finger pulls a whole painting up or down out of its place. */
export const pullOut = (state: AppState, x: number, y: number): AppState =>
  canZoom(state) ? { ...state, pulled: { x, y }, away: Math.min(0.98, Math.abs(y) / (0.42 * state.frame.vh)), gripped: true } : state;

/** The hand lets go of it: thrown or far enough away it goes back to its folio, otherwise it springs back. */
export const drop = (state: AppState, thrown = false): AppState => {
  if (!state.gripped) return state;
  const enough = state.pulled === NO_WAY ? state.away > ENOUGH : Math.abs(state.pulled.y) > 0.12 * state.frame.vh;
  return thrown || enough ? close(state) : { ...state, gripped: false };
};

export const showWhole = (state: AppState): AppState => ({ ...state, viewTarget: FIT, glide: NO_WAY, lifeSize: false });

/** Room to push a painting that is larger than the window, and none when it fits. */
const slack = (size: number, room: number): number => (size > room ? (size - room) / 2 + AIR * room : 0);

const shiftLifeSize = (state: AppState, dx: number, dy: number): AppState => {
  const { vw, vh } = state.frame;
  const rect = lifeRectOf({ ...state, lifeShift: NO_WAY }, frontWork(state));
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

/** What was thrown goes on by itself for a while, see tickGlide. A hand that touches it stops it. */
export const throwOn = (state: AppState, glide: Way): AppState => (canPan(state) && !state.calm ? { ...state, glide } : state);
export const stopIt = (state: AppState): AppState => (state.glide === NO_WAY ? state : { ...state, glide: NO_WAY });

/** Everything but one colour steps back into the page. Of the page's own colour nothing would be left to see. */
export const isolate = (state: AppState, hex: string | null): AppState => {
  const onlyHex = hex === state.tint?.colours.page ? null : hex;
  return state.onlyHex === onlyHex ? state : { ...state, onlyHex };
};

/** One of the painting's colours becomes the page, and the painting is whole again. Null gives the page its own colour back. */
export const paintPage = (state: AppState, hex: string | null): AppState => {
  const slot = frontSlot(state);
  if (hex === null) return state.tint === null ? state : { ...state, onlyHex: null, tint: null };
  if (wishedAt(state, slot).page === hex) return state;
  const colours: Colours = { ...workInFront(state).colours, page: hex, paint: hex, ink: toHex(inkFor(parseHex(hex))) };
  return { ...state, onlyHex: null, tint: { slot, colours } };
};

export const setLifeSize = (state: AppState, on: boolean): AppState => ({
  ...state,
  lifeSize: on && Boolean(workInFront(state).size),
  lifeShift: NO_WAY,
  glide: NO_WAY,
  viewTarget: FIT,
  onlyHex: null,
});

export const calibrate = (state: AppState, pixelsPerMm: number): AppState =>
  shiftLifeSize({ ...state, pixelsPerMm }, 0, 0);

export const resize = (state: AppState, frame: Frame): AppState => {
  const view = carriedOver(state.viewTarget, boundsOf(state), boundsOf({ ...state, frame }));
  return shiftLifeSize({ ...state, frame, view, viewTarget: view, glide: NO_WAY, trail: EMPTY_TRAIL }, 0, 0);
};
