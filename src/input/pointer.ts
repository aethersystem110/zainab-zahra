import { canPan } from '../app/actions.ts';
import { handDown, handMoves, handRests, handUp, NO_HAND, type Contact, type Moment } from '../app/hand.ts';
import type { Machine } from '../app/machine.ts';
import { pointAt, pointAway, spotAt, type Spot } from '../app/pointing.ts';
import type { AppState } from '../app/state.ts';

/** A finger that has not moved for this long rests. */
const REST_MS = 280;
/** A finger that came down on a word may move this far, in pixels, and still mean the word. */
const WOBBLE = 10;

const cursorFor = (state: AppState, spot: Spot, held: boolean): string => {
  if (state.mode === 'about') return 'default';
  if (held) return 'grabbing';
  if (state.mode === 'work') {
    if (canPan(state)) return 'grab';
    return spot.on === 'front' && !state.lifeSize ? 'zoom-in' : 'default';
  }
  return spot.on === 'front' ? 'zoom-in' : spot.on === 'other' ? 'pointer' : 'default';
};

const contactOf = (e: PointerEvent): Contact => ({ id: e.pointerId, x: e.clientX, y: e.clientY });

// Everywhere here the time of an event is when it happened. After a frame that took long, several are handled at once.

/** Here a finger has something of its own to do: it scrolls the text about her, or sets the size of the card. */
const OWN = '.about-back, .corner';

/**
 * Words and buttons lie where the thumb is. A finger that comes down on them and then moves on means the deck behind
 * them, so it is handed over: how it came down, and its first movement.
 */
const listenToWords = (words: HTMLElement, onSwipe: (down: PointerEvent, move: PointerEvent) => void): void => {
  let down: PointerEvent | null = null;
  let isGone = false;
  words.addEventListener('pointerdown', (e) => {
    isGone = false;
    down = e.pointerType === 'touch' && !(e.target as Element).closest(OWN) ? e : null;
  });
  words.addEventListener('pointermove', (e) => {
    if (down?.pointerId !== e.pointerId || Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= WOBBLE) return;
    onSwipe(down, e);
    [down, isGone] = [null, true];
  });
  // some browsers call a short way a click all the same; one from the keyboard has no detail
  words.addEventListener('click', (e) => {
    if (!isGone || e.detail === 0) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
};

export const listenToPointer = (canvas: HTMLCanvasElement, words: HTMLElement, machine: Machine): void => {
  let hand = NO_HAND;
  let resting = 0;

  const under = ({ x, y }: Contact): Spot => spotAt(machine.state(), machine.folios(), x, y);
  const take = ([next, state]: Moment): void => {
    hand = next;
    machine.send(() => state);
  };

  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const at = contactOf(e);
    window.clearTimeout(resting);
    take(handDown(hand, machine.state(), at, e.timeStamp));
    // the painting leans towards a mouse wherever it goes; a finger has to ask for it
    if (e.pointerType !== 'mouse') resting = window.setTimeout(() => take(handRests(hand, machine.state(), under(at))), REST_MS);
  };

  const onMove = (e: PointerEvent): void => {
    const at = contactOf(e);
    const held = hand.contacts.some((c) => c.id === at.id);
    const spot = under(at);
    if (held) take(handMoves(hand, machine.state(), at, spot, e.timeStamp));
    if (e.pointerType === 'touch') return;
    canvas.style.cursor = cursorFor(machine.state(), spot, held && hand.doing !== 'waits');
    if (!held) machine.send((s) => pointAt(s, spot, at.x, at.y, performance.now() / 1000, Math.random));
  };

  const onUp = (e: PointerEvent): void => {
    window.clearTimeout(resting);
    const at = contactOf(e);
    take(handUp(hand, machine.state(), at, under(at), e.timeStamp, e.type === 'pointerup'));
  };

  listenToWords(words, (down, move) => {
    canvas.setPointerCapture(move.pointerId);
    take(handDown(hand, machine.state(), contactOf(down), down.timeStamp));
    onMove(move);
  });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => machine.send(pointAway));
};
