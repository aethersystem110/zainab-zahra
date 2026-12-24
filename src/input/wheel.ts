import { isLive } from '../app/live.ts';
import type { Machine } from '../app/machine.ts';
import { NOT_WHEELING, wheeled, wheelOn } from '../app/wheeling.ts';

export const listenToWheel = (machine: Machine): void => {
  let wheeling = NOT_WHEELING;
  const onWheel = (e: WheelEvent): void => {
    if (!isLive() || (e.target as Element | null)?.closest?.('.about-back')) return;
    e.preventDefault();
    const now = performance.now();
    wheeling = wheelOn(wheeling, e, machine.state(), now);
    machine.send((s) => wheeled(s, wheeling, e, now));
  };
  addEventListener('wheel', onWheel, { passive: false });
};
