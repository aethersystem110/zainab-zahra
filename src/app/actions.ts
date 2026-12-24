import { inkFor, parseHex, toHex } from '../core/colour.ts';
import { drag, goTo, hold, release, restOf, turn } from '../core/deck.ts';
import { openedPicture, type Frame } from '../core/layout.ts';
import { clamp } from '../core/math.ts';
import { pushed, type Push } from '../core/push.ts';
import { refilter, slotOf, workAt } from '../core/sequence.ts';
import type { Colours, Work } from '../core/types.ts';
import { FIT, maxZoom, panBy, zoomAt, type Bounds } from '../core/zoom.ts';
import { EMPTY_TRAIL } from '../render/trail.ts';
import { wishedAt } from './page.ts';
import { lifeRectOf } from './scene.ts';
import { setOf, type AppState, type Filter } from './state.ts';

export const frontSlot = (state: AppState): number => restOf(state.deck);
export const frontWork = (state: AppState): number => workAt(state.sequence, frontSlot(state));
export const workInFront = (state: AppState): Work => state.works[frontWork(state)]!;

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

const CENTRED = { x: 0, y: 0 } as const;

/** What belongs to one painting only is put away before the next one comes. */
const putAway = (state: AppState): AppState => ({
  ...state,
  away: 0,
  viewTarget: FIT,
  lifeSize: false,
  lifeShift: CENTRED,
  onlyHex: null,
  lensOn: false,
  liftSlot: null,
  trail: EMPTY_TRAIL,
});

/** Real size stays on from one painting to the next, so that they can be compared. */
export const step = (state: AppState, folios: number, now: number, samePush = false): AppState => {
  if (!deckListens(state, samePush)) return state;
  const next = { ...putAway(state), deck: turn(state.deck, folios, now) };
  return { ...next, lifeSize: state.lifeSize && Boolean(workInFront(next).size) };
};

/** One step of a push on a trackpad. */
export const scroll = (state: AppState, push: Push, now: number): AppState =>
  push.phase === 'echo' || !deckListens(state) ? state : { ...putAway(state), deck: pushed(state.deck, push, now) };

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
  const sequence = known === null ? refilter(state.sequence, setOf(state.works, 'all'), here).seq : state.sequence;
  const deck = goTo(state.deck, known ?? slotOf(sequence, work, here) ?? here);
  return { ...putAway(state), nextFilter: null, filter: known === null ? 'all' : state.filter, sequence, deck };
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
  const colours: Colours = { ...workInFront(state).colours, page: hex, ink: toHex(inkFor(parseHex(hex))) };
  return { ...state, onlyHex: null, tint: { slot, colours } };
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
