import { scroll, step, zoom } from '../app/actions.ts';
import { isLive } from '../app/live.ts';
import type { Machine } from '../app/machine.ts';
import { isNotch } from '../core/deck.ts';

const LINE = 40;
/** One click of the wheel brings an opened painting this much closer. */
const NOTCH = 1.32;

const pixelsOf = (e: WheelEvent): number => {
  const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  return e.deltaMode === 1 ? by * LINE : e.deltaMode === 2 ? by * innerHeight : by;
};

/** Turns the deck, or brings an opened painting closer. */
export const listenToWheel = (machine: Machine): void => {
  let before = -1e9;
  const onWheel = (e: WheelEvent): void => {
    if (!isLive() || (e.target as Element | null)?.closest?.('.about-back')) return;
    e.preventDefault();
    const now = performance.now();
    const notch = isNotch(e, now - before);
    before = now;
    const pixels = pixelsOf(e);
    if (!pixels) return;
    const { mode } = machine.state();
    if (mode === 'work') {
      const factor = notch && !e.ctrlKey ? NOTCH ** -Math.sign(pixels) : Math.exp(-pixels * (e.ctrlKey ? 0.011 : 0.0034));
      machine.send((s) => zoom(s, factor, e.clientX, e.clientY));
    } else if (!e.ctrlKey) {
      machine.send((s) => (notch ? step(s, Math.sign(pixels), now) : scroll(s, pixels, now)));
    }
  };
  addEventListener('wheel', onWheel, { passive: false });
};
