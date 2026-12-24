import { guessPixelsPerMm, validCalibration } from '../core/measure.ts';
import { frameOf, type Frame, type Insets } from '../core/layout.ts';
import type { WordSheet } from '../core/name.ts';
import type { Site, Work } from '../core/types.ts';
import { listenToKeys } from '../input/keys.ts';
import { listenToPointer } from '../input/pointer.ts';
import { listenToWheel } from '../input/wheel.ts';
import type { Gl } from '../render/gl.ts';
import { roomFor } from '../render/room.ts';
import { createStage, type Stage } from '../render/stage.ts';
import { createRouter } from '../router.ts';
import { make } from '../ui/dom.ts';
import { createInterface } from '../ui/interface.ts';
import { createList } from '../ui/list.ts';
import * as act from './actions.ts';
import { isLive } from './live.ts';
import { createMachine, type Machine } from './machine.ts';
import { startState, type AppState, type Mode } from './state.ts';

export interface Ingredients {
  readonly site: Site;
  readonly works: readonly Work[];
  readonly sheet: WordSheet;
  readonly wordsUrl: string;
  readonly base: string;
  readonly onFailure: (why: unknown) => void;
}

const CALIBRATION = 'pixels-per-mm';

const remembered = (): number | null => {
  try {
    return validCalibration(localStorage.getItem(CALIBRATION));
  } catch {
    // storage can be switched off; then the usual size of screens is good enough
    return null;
  }
};

const remember = (value: number): void => {
  try {
    localStorage.setItem(CALIBRATION, value.toFixed(3));
  } catch {
    // nothing is lost but the setting
  }
};

const contextOf = (canvas: HTMLCanvasElement): Gl => {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default',
  });
  if (!gl) throw new Error('This browser has no WebGL 2.');
  return gl;
};

/** Phones and tablets. */
const byTouch = (): boolean => matchMedia('(pointer: coarse)').matches;

const firstState = (works: readonly Work[], frame: Frame): AppState => {
  const { route, slug } = document.body.dataset;
  const index = works.findIndex((w) => w.slug === slug);
  const mode: Mode = route === 'work' && index >= 0 ? 'work' : route === 'about' ? 'about' : 'deck';
  return startState({
    works,
    frame,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    mode,
    work: Math.max(0, index),
    pixelsPerMm: remembered() ?? guessPixelsPerMm(byTouch(), frame.vw, frame.vh),
  });
};

const share = async (state: AppState, base: string): Promise<string> => {
  const work = act.workInFront(state);
  const url = new URL(`${base}work/${work.slug}/`, location.href).href;
  if (navigator.share && byTouch()) {
    try {
      await navigator.share({ title: work.title, url });
      return 'Share';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'Share';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch {
    return 'Copy this page’s address';
  }
};

const need = <T extends Element>(selector: string, type: new () => T): T => {
  const node = document.querySelector(selector);
  if (!(node instanceof type)) throw new Error(`The page has no ${selector}.`);
  return node;
};

/** Back to where the keyboard was. If that was nowhere, it still has to leave the button that goes away. */
const focusAgain = (place: HTMLElement | null): void => {
  // the caption is written anew, and the link in it that opened the painting as well
  const now = place?.matches('[data-open]') ? document.querySelector<HTMLElement>('.caption-text:not(.under) [data-open]') : place;
  if (now?.isConnected && now !== document.body) now.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

interface Connected {
  /** Runs after each drawn frame. */
  readonly after: (state: AppState, folios: ReturnType<Machine['folios']>) => void;
  /** Measures the text about her, whose folio is as high as the text. */
  readonly measure: () => void;
}

/** Everything that reacts to the visitor. */
const connect = (all: Ingredients, machine: Machine, canvas: HTMLCanvasElement): Connected => {
  const { site, base } = all;
  const main = need('#main', HTMLElement);
  const router = createRouter(machine, site, base);
  let mode: Mode = machine.state().mode;
  let returnTo: HTMLElement | null = null;
  const words = need('#ui', HTMLElement);
  const ui = createInterface(words, all, {
    onFilter: (filter) => machine.send((s) => act.pickFilter(s, filter)),
    onClose: () => machine.send(act.close),
    onStep: (by) => machine.send((s) => act.step(s, by, performance.now())),
    onLifeSize: () => machine.send((s) => act.setLifeSize(s, !s.lifeSize)),
    onShare: () => share(machine.state(), base),
    onLook: (hex) => machine.send((s) => act.isolate(s, hex)),
    onPaint: (hex) => machine.send((s) => act.paintPage(s, s.tint?.colours.page === hex ? null : hex)),
    onPixelsPerMm: (value) => {
      remember(value);
      machine.send((s) => act.calibrate(s, value));
    },
  });
  listenToWheel(machine);
  listenToKeys(machine);
  listenToPointer(canvas, words, machine);
  listenToLinks(machine);
  const list = createList(main, machine.state().works, (work) => machine.send((s) => act.goToWork(s, work)));
  const after = (state: AppState, folios: ReturnType<Machine['folios']>): void => {
    const { activeElement } = document;
    router.follow(state);
    ui.show(state, folios);
    list.show(act.frontWork(state));
    if (state.mode === mode) return;
    if (mode === 'deck') returnTo = activeElement instanceof HTMLElement ? activeElement : null;
    mode = state.mode;
    main.inert = mode !== 'deck';
    if (mode === 'deck') focusAgain(returnTo);
    else ui.focusOpened(state);
  };
  const measure = (): void => {
    const aboutHeight = ui.aboutHeight(machine.state().frame);
    machine.send((s) => (s.aboutHeight === aboutHeight ? s : { ...s, aboutHeight }));
  };
  measure();
  // letters of another font take another height
  document.fonts.addEventListener('loadingdone', measure);
  return { after, measure };
};

/** Links to paintings and to the text about her open in place. Everything else is left alone. */
const listenToLinks = (machine: Machine): void => {
  const indexOf = (link: Element): number => {
    const slug = link.closest<HTMLElement>('[data-slug]')?.dataset['slug'];
    return machine.state().works.findIndex((w) => w.slug === slug);
  };
  document.addEventListener('click', (e) => {
    const link = (e.target as Element | null)?.closest?.('a');
    if (!isLive() || !link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const index = indexOf(link);
    if (link.hasAttribute('data-open')) machine.send(act.openFront);
    else if (link.hasAttribute('data-about')) machine.send(act.showAbout);
    else if (link.hasAttribute('data-home') || link.closest('.site')) machine.send(act.close);
    else if (index >= 0 && link.matches('.works .picture')) machine.send((s) => act.openFront(act.goToWork(s, index)));
    else return;
    e.preventDefault();
  });
};

/** What the camera and the bars of a phone cover, as app.css knows it. */
const insetsNow = (): Insets => {
  const style = getComputedStyle(document.documentElement);
  const at = (side: keyof Insets): number => Number.parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
  return { top: at('top'), right: at('right'), bottom: at('bottom'), left: at('left') };
};

/** The canvas always covers the window; its own size is right even while a phone's toolbars move. */
const frameNow = (canvas: HTMLCanvasElement): Frame =>
  frameOf(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight, insetsNow());

const sameSize = (a: Frame, b: Frame): boolean =>
  a.vw === b.vw && a.vh === b.vh && String(Object.values(a.safe)) === String(Object.values(b.safe));

/** How long a device may keep the graphics card to itself while someone is looking. */
const PATIENCE_MS = 5000;

interface Survival {
  readonly lose: () => void;
  readonly build: () => void;
  readonly giveUp: (why: Error) => void;
}

/**
 * Phones take the graphics card away from pages in the background. Then everything on it is gone,
 * and is made again as soon as the card is back.
 */
const survive = (canvas: HTMLCanvasElement, { lose, build, giveUp }: Survival): void => {
  let timer = 0;
  const waitForIt = (): void => {
    window.clearTimeout(timer);
    if (document.hidden || !canvas.hidden) return;
    timer = window.setTimeout(() => giveUp(new Error('The graphics card did not come back.')), PATIENCE_MS);
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lose();
    canvas.hidden = true;
    waitForIt();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    window.clearTimeout(timer);
    canvas.hidden = false;
    build();
  });
  document.addEventListener('visibilitychange', waitForIt);
};

/** The canvas follows the size of its window, and the sharpness of the screen the window is moved to. */
const watchWindow = (canvas: HTMLCanvasElement, machine: Machine, fit: () => void): void => {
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
  // turned by half, a phone keeps the size of its window, but the camera is on the other side
  const covered = make('i', { class: 'covered', 'aria-hidden': 'true' });
  document.body.append(covered);
  const observer = new ResizeObserver(follow);
  observer.observe(canvas);
  observer.observe(covered);
  watchScreen();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', () => machine.send((s) => ({ ...s, calm: motion.matches })));
};

export const startApp = (all: Ingredients): Machine => {
  const canvas = need('#stage', HTMLCanvasElement);
  const gl = contextOf(canvas);
  const start = firstState(all.works, frameNow(canvas));
  let connected: Connected | null = null;
  let stage: Stage | null = null;
  const machine = createMachine(start, (state, folios) => connected?.after(state, folios));
  const fit = (): void => stage?.renderer.resize(machine.state().frame, devicePixelRatio || 1);
  const build = (): void => {
    const { works, sheet, wordsUrl, base } = all;
    stage = createStage({ gl, works, sheet, wordsUrl, base, room: roomFor(byTouch()), onChange: machine.wake });
    fit();
    machine.use(stage);
  };
  build();
  connected = connect(all, machine, canvas);
  const { measure } = connected;
  watchWindow(canvas, machine, () => {
    fit();
    measure();
  });
  const lose = (): void => {
    stage?.end();
    machine.use(null);
  };
  survive(canvas, { lose, build, giveUp: all.onFailure });
  return machine;
};
