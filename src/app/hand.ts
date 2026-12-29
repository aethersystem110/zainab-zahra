import {
  bringForward, canPan, close, dragLength, drop, grab, letGo, openFront, pan, pinch, pull, pullOut, showWhole, stopIt,
  throwOn, zoom,
} from './actions.ts';
import { lookAt, pointAway, type Spot } from './pointing.ts';
import { NO_WAY, type AppState, type Way } from './state.ts';

/** A finger or mouse that moves less than this has clicked, not dragged. */
const SLOP = 7;
/** Some people tap slowly. A finger that is lifted within this time where it came down has tapped, although it rested. */
const SLOW_TAP_MS = 600;
/** A click on an opened painting brings it this much closer. */
const CLOSER = 3;
/** The second tap of a double tap comes within this time. It belongs to the first one. */
const TWICE_MS = 350;
/** A hand that stands still this long before it lets go throws nothing. */
const PAUSE_MS = 90;
/** A painting that is pulled away faster than this, in pixels a second, goes back to its folio wherever it is. */
const THROWN = 650;
/** Two fingers that spread this much on the deck open the painting in front. */
const SPREAD = 1.16;

/** One finger, the pen or the held button of the mouse. */
export interface Contact {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** What the hand does. It waits until its first movement shows what it wants, and is done when nothing more may follow. */
type Doing = 'waits' | 'turns' | 'pulls' | 'moves' | 'pinches' | 'looks' | 'done';

export interface Hand {
  readonly contacts: readonly Contact[];
  readonly doing: Doing;
  /** Where it was when it began to move something. */
  readonly start: Way;
  readonly startTarget: number;
  /** Which way it went first. */
  readonly axis: 'x' | 'y';
  /** Without any movement it is a click. */
  readonly clicks: boolean;
  /** The deck is in the hand, and this many pixels turn it by one folio. */
  readonly taken: boolean;
  readonly length: number;
  /** Pixels a second, smoothed. */
  readonly speed: Way;
  readonly last: number;
  /** How much two fingers have spread since the second one came. */
  readonly spread: number;
  /** When a click last opened or enlarged a painting. */
  readonly clicked: number;
}

/** The hand, and what the page looks like after what it did. */
export type Moment = readonly [Hand, AppState];

export const NO_HAND: Hand = {
  contacts: [], doing: 'waits', start: NO_WAY, startTarget: 0, axis: 'y', clicks: false, taken: false, length: 1,
  speed: NO_WAY, last: 0, spread: 1, clicked: -1e9,
};

/** A finger comes down. The first one may click, turn, pull or move something, a second one makes it a pinch. */
export const handDown = (hand: Hand, state: AppState, contact: Contact, now: number): Moment => {
  const others = hand.contacts.filter((c) => c.id !== contact.id);
  if (others.length > 1) return [hand, state];
  const fresh: Hand = {
    ...NO_HAND, contacts: [...others, contact], start: contact, startTarget: state.deck.target, last: now, clicked: hand.clicked,
  };
  if (others.length === 0) return [{ ...fresh, clicks: true }, stopIt(state)];
  const before = hand.doing === 'turns' ? letGo(state, 0, now) : hand.doing === 'looks' ? pointAway(state) : state;
  return [{ ...fresh, doing: 'pinches' }, stopIt(before)];
};

/** What the first movement of a single finger means. */
const meaningOf = (state: AppState, axis: Hand['axis']): Doing => {
  if (canPan(state)) return 'moves';
  return state.mode === 'work' && !state.lifeSize && axis === 'y' ? 'pulls' : 'turns';
};

const pinched = (hand: Hand, state: AppState, contacts: readonly Contact[]): Moment => {
  const [a, b] = hand.contacts as [Contact, Contact];
  const [c, d] = contacts as [Contact, Contact];
  const factor = Math.hypot(c.x - d.x, c.y - d.y) / Math.max(8, Math.hypot(a.x - b.x, a.y - b.y));
  const [x, y] = [(c.x + d.x) / 2, (c.y + d.y) / 2];
  const next = { ...hand, contacts, spread: hand.spread * factor };
  if (state.mode === 'deck') return [next, next.spread > SPREAD && hand.spread <= SPREAD ? openFront(state) : state];
  return [next, pan(pinch(state, factor, x, y), x - (a.x + b.x) / 2, y - (a.y + b.y) / 2)];
};

/** Down and to the left both mean onwards: the folio falls, or is pushed aside like a page. */
const turned = (hand: Hand, state: AppState, { x, y }: Contact, now: number): Moment => {
  const sideways = hand.axis === 'x';
  const held = hand.taken ? state : grab(state, now, sideways);
  // right after something was closed the deck does not listen yet: the way of the finger begins when it does
  if (!hand.taken && !held.deck.held) return [{ ...hand, start: { x, y } }, state];
  // the next painting has another shape, so this is measured only once
  const length = hand.taken ? hand.length : dragLength(state, sideways);
  const way = sideways ? hand.start.x - x : y - hand.start.y;
  return [{ ...hand, taken: true, length }, pull(held, hand.startTarget + way / length, now)];
};

/** The painting comes along, from where it is at that moment. */
const pulledOut = (hand: Hand, state: AppState, { x, y }: Contact): Moment => {
  const next = pullOut(state, x - hand.start.x, y - hand.start.y);
  return next === state ? [{ ...hand, start: { x, y } }, state] : [hand, next];
};

/** The smoothed speed of a finger. Its last movements count most. No screen reports it more often than every 4 ms. */
const speedOf = (hand: Hand, was: Contact, contact: Contact, now: number): Way => {
  const seconds = Math.max(4, now - hand.last) / 1000;
  const mix = (before: number, way: number): number => before * 0.6 + (way / seconds) * 0.4;
  return { x: mix(hand.speed.x, contact.x - was.x), y: mix(hand.speed.y, contact.y - was.y) };
};

/** The hand sets out as soon as it has moved far enough to be understood. Nothing jumps: it begins where the hand is then. */
const setOut = (hand: Hand, state: AppState, { x, y }: Contact): Hand => {
  const [dx, dy] = [x - hand.start.x, y - hand.start.y];
  if (Math.hypot(dx, dy) <= SLOP) return hand;
  const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  const doing = meaningOf(state, axis);
  // a painting that is still on its way back is caught where it is
  const start = doing === 'pulls' ? { x: x - state.pulled.x, y: y - state.pulled.y } : { x, y };
  return { ...hand, axis, doing, start, clicks: false };
};

/** A finger that is down moves. spot: what lies under it. */
export const handMoves = (hand: Hand, state: AppState, contact: Contact, spot: Spot, now: number): Moment => {
  const was = hand.contacts.find((c) => c.id === contact.id);
  if (!was) return [hand, state];
  const contacts = hand.contacts.map((c) => (c.id === contact.id ? contact : c));
  if (hand.doing === 'pinches') return pinched(hand, state, contacts);
  const going = hand.doing === 'waits' || hand.doing === 'looks' ? setOut(hand, state, contact) : hand;
  if (going.doing === 'looks') return [{ ...going, contacts }, lookAt(state, spot, contact.x, contact.y)];
  if (going.doing === 'waits' || going.doing === 'done') return [{ ...going, contacts }, state];
  const next: Hand = { ...going, contacts, speed: speedOf(hand, was, contact, now), last: now };
  // what leaned towards a finger that rested lies flat again as soon as that sets out
  const here = hand.doing === 'looks' ? pointAway(state) : state;
  if (going.doing === 'moves') return [next, pan(here, contact.x - was.x, contact.y - was.y)];
  return going.doing === 'turns' ? turned(next, here, contact, now) : pulledOut(next, here, contact);
};

/** A finger rests where it came down. The painting in front leans towards it until it is lifted or moves on. */
export const handRests = (hand: Hand, state: AppState, spot: Spot): Moment => {
  const at = hand.contacts[0];
  const looks = at && hand.doing === 'waits' && hand.clicks && state.mode === 'deck' && spot.on === 'front';
  return looks ? [{ ...hand, doing: 'looks', clicks: false }, lookAt(state, spot, at.x, at.y)] : [hand, state];
};

const click = (state: AppState, spot: Spot, x: number, y: number): AppState => {
  if (state.mode === 'deck') {
    if (spot.on === 'front') return openFront(state);
    return spot.on === 'other' ? bringForward(state, spot.slot) : state;
  }
  if (state.mode === 'about') return spot.on === 'page' ? close(state) : state;
  if (spot.on !== 'front') return state.lifeSize ? showWhole(state) : close(state);
  if (state.lifeSize) return showWhole(state);
  return state.viewTarget.zoom > 1.4 ? showWhole(state) : zoom(state, CLOSER, x, y);
};

/** Of two quick taps on a painting the second one is not a wish of its own: it would only undo the first one. */
const clicked = (hand: Hand, state: AppState, spot: Spot, { x, y }: Contact, now: number): Moment => {
  const onPainting = state.mode === 'work' || spot.on === 'front';
  if (onPainting && now - hand.clicked < TWICE_MS) return [hand, state];
  return [onPainting ? { ...hand, clicked: now } : hand, click(state, spot, x, y)];
};

const released = (hand: Hand, state: AppState, now: number): AppState => {
  const speed = now - hand.last > PAUSE_MS ? NO_WAY : hand.speed;
  switch (hand.doing) {
    case 'looks': return pointAway(state);
    case 'moves': return throwOn(state, speed);
    case 'pulls': return drop(state, Math.abs(speed.y) > THROWN && Math.sign(speed.y) === Math.sign(state.pulled.y));
    case 'turns': return letGo(state, (hand.axis === 'x' ? -speed.x : speed.y) / hand.length, now);
    default: return state;
  }
};

const hasTapped = ({ clicks, doing, start, last }: Hand, { x, y }: Contact, now: number): boolean =>
  clicks || (doing === 'looks' && now - last < SLOW_TAP_MS && Math.hypot(x - start.x, y - start.y) <= SLOP);

/** A finger is lifted. given: false when the browser took it away, which is neither a click nor a throw. */
export const handUp = (hand: Hand, state: AppState, contact: Contact, spot: Spot, now: number, given = true): Moment => {
  if (!hand.contacts.some((c) => c.id === contact.id)) return [hand, state];
  const contacts = hand.contacts.filter((c) => c.id !== contact.id);
  const open: Hand = { ...NO_HAND, contacts, clicked: hand.clicked };
  const [left] = contacts;
  if (left) {
    const next = drop(state);
    // the finger that stays goes on moving an enlarged painting; anything else it would only do by accident
    return [{ ...open, doing: canPan(next) ? 'waits' : 'done', start: left, last: now }, next];
  }
  if (given && hasTapped(hand, contact, now)) {
    return clicked(open, hand.doing === 'looks' ? pointAway(state) : state, spot, contact, now);
  }
  return [open, given ? released(hand, state, now) : released({ ...hand, speed: NO_WAY }, state, now)];
};
