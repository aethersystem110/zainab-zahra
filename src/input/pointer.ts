import {
  bringForward, canPan, close, dragLength, grab, letGo, openFront, pan, pull, showWhole, zoom,
} from '../app/actions.ts';
import type { Machine } from '../app/machine.ts';
import { pointAt, pointAway, spotAt, type Spot } from '../app/pointing.ts';
import type { AppState } from '../app/state.ts';

/** A finger or mouse that moves less than this has clicked, not dragged. */
const SLOP = 7;
/** A click on an opened painting brings it this much closer. */
const CLOSER = 3;

interface Touch {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

interface Gesture {
  readonly startX: number;
  readonly startY: number;
  readonly startTarget: number;
  /** Which way the hand went first. */
  readonly axis: 'x' | 'y' | null;
  readonly moved: boolean;
  /** The hand has the deck. */
  readonly taken: boolean;
  /** Folios a second, smoothed. */
  readonly speed: number;
  readonly lastTarget: number;
  readonly lastTime: number;
}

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

/** Down and to the left both mean onwards: the folio falls, or is pushed aside like a page. */
const targetOf = (g: Gesture, state: AppState, x: number, y: number): number =>
  g.axis === 'x'
    ? g.startTarget - (x - g.startX) / (state.frame.vw * 0.62)
    : g.startTarget + (y - g.startY) / dragLength(state.frame);

const cursorFor = (state: AppState, spot: Spot, held: boolean): string => {
  if (state.mode === 'work') {
    if (canPan(state)) return held ? 'grabbing' : 'grab';
    if (state.lifeSize) return 'default';
    return spot.on === 'front' ? 'zoom-in' : 'default';
  }
  if (state.mode === 'about') return 'default';
  return spot.on === 'front' ? 'zoom-in' : spot.on === 'other' ? 'pointer' : 'default';
};

export const listenToPointer = (canvas: HTMLCanvasElement, machine: Machine): void => {
  let touches: readonly Touch[] = [];
  let gesture: Gesture | null = null;

  const spot = (x: number, y: number): Spot => spotAt(machine.state(), machine.folios(), x, y);

  const pinch = (from: readonly Touch[], to: readonly Touch[]): void => {
    const [a, b] = from as [Touch, Touch];
    const [c, d] = to as [Touch, Touch];
    const factor = Math.hypot(c.x - d.x, c.y - d.y) / Math.max(8, Math.hypot(a.x - b.x, a.y - b.y));
    const [x, y] = [(c.x + d.x) / 2, (c.y + d.y) / 2];
    machine.send((s) => pan(zoom(s, factor, x, y), x - (a.x + b.x) / 2, y - (a.y + b.y) / 2));
  };

  const dragged = (g: Gesture, e: PointerEvent): Gesture => {
    const now = performance.now();
    const state = machine.state();
    const axis = g.axis ?? (Math.abs(e.clientX - g.startX) > Math.abs(e.clientY - g.startY) ? 'x' : 'y');
    if (!g.taken) {
      machine.send((s) => grab(s, now));
      // right after something was closed the deck does not listen yet: the way of the finger begins when it does
      if (!machine.state().deck.held) return { ...g, axis, moved: true, startX: e.clientX, startY: e.clientY };
    }
    const next = { ...g, axis, moved: true, taken: true };
    const target = targetOf(next, state, e.clientX, e.clientY);
    machine.send((s) => pull(s, target, now));
    const seconds = Math.max(0.001, (now - g.lastTime) / 1000);
    const speed = g.speed * 0.6 + ((target - g.lastTarget) / seconds) * 0.4;
    return { ...next, speed, lastTarget: target, lastTime: now };
  };

  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    touches = [...touches.filter((t) => t.id !== e.pointerId), { id: e.pointerId, x: e.clientX, y: e.clientY }];
    const target = machine.state().deck.target;
    const fresh = {
      startX: e.clientX, startY: e.clientY, startTarget: target, axis: null, moved: false, taken: false,
      speed: 0, lastTarget: target, lastTime: performance.now(),
    };
    if (touches.length === 2 && gesture?.moved) machine.send((s) => letGo(s, 0, performance.now()));
    // a second finger begins a pinch, which is never a click
    gesture = touches.length === 1 ? fresh : { ...fresh, moved: true };
  };

  const moveHeld = (e: PointerEvent, was: Touch): void => {
    const before = touches;
    touches = touches.map((t) => (t.id === e.pointerId ? { ...t, x: e.clientX, y: e.clientY } : t));
    if (touches.length === 2) return pinch(before, touches);
    if (!gesture) return;
    const far = Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) > SLOP;
    if (!gesture.moved && !far) return;
    if (canPan(machine.state())) {
      gesture = { ...gesture, moved: true };
      machine.send((s) => pan(s, e.clientX - was.x, e.clientY - was.y));
    } else gesture = dragged(gesture, e);
  };

  const onMove = (e: PointerEvent): void => {
    const held = touches.find((t) => t.id === e.pointerId);
    if (held) moveHeld(e, held);
    if (e.pointerType !== 'mouse') return;
    const over = spot(e.clientX, e.clientY);
    canvas.style.cursor = cursorFor(machine.state(), over, Boolean(held && gesture?.moved));
    if (!held) machine.send((s) => pointAt(s, over, e.clientX, e.clientY, performance.now() / 1000, Math.random));
  };

  const onUp = (e: PointerEvent): void => {
    const known = touches.some((t) => t.id === e.pointerId);
    touches = touches.filter((t) => t.id !== e.pointerId);
    if (!known || !gesture) return;
    const g = gesture;
    if (touches.length > 0) return;
    gesture = null;
    const now = performance.now();
    if (g.moved) {
      const paused = now - g.lastTime > 90;
      machine.send((s) => letGo(s, paused ? 0 : g.speed, now));
    } else if (e.type === 'pointerup') {
      const over = spot(e.clientX, e.clientY);
      machine.send((s) => click(s, over, e.clientX, e.clientY));
    }
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => machine.send(pointAway));
};
