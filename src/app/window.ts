import { frameOf, hasRoom, type Frame, type Insets } from '../core/layout.ts';
import { clamp } from '../core/math.ts';
import { make } from '../ui/dom.ts';
import * as act from './actions.ts';
import type { Machine } from './machine.ts';

/** What the page has to know about the window it is shown in. */

/** The usual size of text, in pixels. */
const USUAL = 16;

/** A letter in that size. Browsers in which someone has chosen larger text make it higher. See app.css. */
const letter = make('i', { class: 'letter', 'aria-hidden': 'true' }, 'a');
/** Its size is another one whenever a camera or a bar covers something else. See app.css. */
const covered = make('i', { class: 'covered', 'aria-hidden': 'true' });

/** What the camera and the bars of a phone cover, as app.css knows it. */
const insetsNow = (): Insets => {
  const style = getComputedStyle(document.documentElement);
  const at = (side: keyof Insets): number => Number.parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
  return { top: at('top'), right: at('right'), bottom: at('bottom'), left: at('left') };
};

/** Text that is smaller than usual only leaves more room. */
const textNow = (): number => {
  if (!letter.isConnected) document.body.append(letter, covered);
  return clamp(Math.round((100 * letter.getBoundingClientRect().height) / USUAL) / 100, 1, 5);
};

/** The canvas always covers the window; its own size is right even while a phone's toolbars move. */
export const frameNow = (canvas: HTMLCanvasElement): Frame =>
  frameOf(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, insetsNow(), textNow());

/** Calls back whenever the window may have got room for the painted page, or lost it. */
export const watchRoom = (changed: (roomy: boolean) => void): void => {
  // the size of the window as it is before two fingers enlarge the plain page
  const { documentElement: page } = document;
  const look = (): void => changed(hasRoom(frameOf(page.clientWidth, page.clientHeight, insetsNow(), textNow())));
  look();
  addEventListener('resize', look);
  new ResizeObserver(look).observe(letter);
};

const sameSize = (a: Frame, b: Frame): boolean =>
  a.vw === b.vw && a.vh === b.vh && a.text === b.text && String(Object.values(a.safe)) === String(Object.values(b.safe));

/** The canvas follows the size of its window, and the sharpness of the screen the window is moved to. */
export const watchWindow = (canvas: HTMLCanvasElement, machine: Machine, fit: () => void): void => {
  let ratio = devicePixelRatio;
  const follow = (): void => {
    const frame = frameNow(canvas);
    if (canvas.hidden || (sameSize(frame, machine.state().frame) && ratio === devicePixelRatio)) return;
    ratio = devicePixelRatio;
    machine.send((s) => act.resize(s, frame));
    fit();
    // a new size empties the canvas, and the browser is about to show it
    machine.redraw();
  };
  const watchScreen = (): void => {
    const same = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    same.addEventListener('change', () => {
      follow();
      watchScreen();
    }, { once: true });
  };
  const observer = new ResizeObserver(follow);
  // turned by half, a phone keeps the size of its window, but the camera is on the other side
  for (const node of [canvas, covered, letter]) observer.observe(node);
  watchScreen();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', () => machine.send((s) => ({ ...s, calm: motion.matches })));
};
