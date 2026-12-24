import { canPan, close, openFront, pan, showWhole, step, zoom } from '../app/actions.ts';
import { isLive } from '../app/live.ts';
import type { Machine } from '../app/machine.ts';
import type { AppState } from '../app/state.ts';

type Change = (state: AppState) => AppState;

const PAN = 140;
const CLOSER = 1.5;

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1],
};

/** An enlarged painting moves under the arrows; otherwise they turn to the next one. */
const byArrow = ([x, y]: readonly [number, number], now: number): Change => (state) =>
  canPan(state) ? pan(state, -x * PAN, -y * PAN) : step(state, x + y, now);

const zoomInMiddle = (factor: number): Change => (state) =>
  zoom(state, factor, state.frame.vw / 2, state.frame.vh / 2);

/** One level back: from close up to the whole painting, from there to the deck. */
const goBack: Change = (state) =>
  state.viewTarget.zoom > 1 || state.lifeSize ? showWhole(state) : close(state);

const changeFor = (e: KeyboardEvent, now: number): Change | null => {
  const arrow = ARROWS[e.key];
  if (arrow) return byArrow(arrow, now);
  const busy = (e.target as Element | null)?.closest?.('a, button');
  switch (e.key) {
    case 'PageDown': return (s) => step(s, 1, now);
    case 'PageUp': return (s) => step(s, -1, now);
    case ' ': return busy ? null : (s) => step(s, e.shiftKey ? -1 : 1, now);
    case 'Enter': return busy ? null : (s) => (s.mode === 'deck' ? openFront(s) : s);
    case 'Escape': return goBack;
    case '+': case '=': return zoomInMiddle(CLOSER);
    case '-': return zoomInMiddle(1 / CLOSER);
    case '0': return showWhole;
    default: return null;
  }
};

/** Remembers whether the last thing used was a mouse or finger, for the focus outlines. */
const watchModality = (): void => {
  const root = document.documentElement;
  addEventListener('pointerdown', () => root.setAttribute('data-by-pointer', ''), true);
  addEventListener('keydown', () => root.removeAttribute('data-by-pointer'), true);
};

export const listenToKeys = (machine: Machine): void => {
  watchModality();
  addEventListener('keydown', (e) => {
    if (!isLive() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // the text about her scrolls by itself; only Escape concerns us there
    if (machine.state().mode === 'about' && e.key !== 'Escape') return;
    const change = changeFor(e, performance.now());
    if (!change) return;
    e.preventDefault();
    machine.send(change);
  });
};
