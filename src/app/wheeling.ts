import { isNotch } from '../core/deck.ts';
import { NO_PUSH, pushOn, type Push } from '../core/push.ts';
import { scroll, step, zoom } from './actions.ts';
import type { AppState, Mode } from './state.ts';

const LINE = 40;
/** One click of the wheel brings an opened painting this much closer. */
const NOTCH = 1.32;
/** After a pause this long the next turn of the wheel is a new one. */
const PAUSE_MS = 150;
/** Steps that follow each other faster than this come from the same trackpad. */
const STREAM_MS = 60;

/** What the browser says about one click of a wheel, one step of a trackpad or one bit of a pinch. */
export interface WheelStep {
  readonly deltaX: number;
  readonly deltaY: number;
  readonly deltaMode: number;
  readonly wheelDeltaY?: number;
  readonly ctrlKey: boolean;
  readonly clientX: number;
  readonly clientY: number;
}

/** What is remembered from one step to the next. */
export interface Wheeling {
  readonly pixels: number;
  readonly notch: boolean;
  readonly push: Push;
  /** What was open when this push or this series of clicks began. It goes on belonging to that. */
  readonly begunIn: Mode;
  readonly last: number;
}

export const NOT_WHEELING: Wheeling = { pixels: 0, notch: false, push: NO_PUSH, begunIn: 'deck', last: -1e9 };

const pixelsOf = ({ deltaX, deltaY, deltaMode }: WheelStep, page: number): number => {
  const by = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
  return deltaMode === 1 ? by * LINE : deltaMode === 2 ? by * page : by;
};

export const wheelOn = (before: Wheeling, event: WheelStep, { mode, deck, frame }: AppState, now: number): Wheeling => {
  const pixels = pixelsOf(event, frame.vh);
  if (!pixels) return { ...before, pixels };
  const since = now - before.last;
  const inStream = since < STREAM_MS && !before.notch;
  const notch = isNotch(event, since) && !inStream;
  const push = notch || event.ctrlKey ? NO_PUSH : pushOn(before.push, pixels, now, deck);
  const anew = since > PAUSE_MS || push.began === now;
  return { pixels, notch, push, begunIn: anew ? mode : before.begunIn, last: now };
};

const closerBy = ({ pixels, notch }: Wheeling, pinch: boolean): number =>
  notch && !pinch ? NOTCH ** -Math.sign(pixels) : Math.exp(-pixels * (pinch ? 0.011 : 0.0034));

/** Turns the deck, or brings an opened painting closer. */
export const wheeled = (state: AppState, wheeling: Wheeling, event: WheelStep, now: number): AppState => {
  const { pixels, notch, push, begunIn } = wheeling;
  const onPainting = begunIn === 'work';
  if (!pixels) return state;
  if (state.mode === 'work') {
    return onPainting ? zoom(state, closerBy(wheeling, event.ctrlKey), event.clientX, event.clientY) : state;
  }
  if (event.ctrlKey) return state;
  if (notch) return step(state, Math.sign(pixels), now, onPainting);
  return onPainting ? state : scroll(state, push, now);
};
