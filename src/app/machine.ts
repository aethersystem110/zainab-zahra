import type { FolioDraw } from '../core/compose.ts';
import type { Stage } from '../render/stage.ts';
import { introQuality, startPace, tickPace } from './pace.ts';
import { foliosOf, sceneOf } from './scene.ts';
import type { AppState } from './state.ts';
import { isStill, tick, type Supply } from './tick.ts';
import { wishesOf } from './wishes.ts';

export interface Machine {
  readonly state: () => AppState;
  readonly folios: () => readonly FolioDraw[];
  /** Changes the state and makes sure it is drawn. */
  readonly send: (change: (state: AppState) => AppState) => void;
  readonly wake: () => void;
  /** Draws now instead of with the next frame. */
  readonly redraw: () => void;
  /** Draws on this stage from now on. Null while there is none: then nothing moves. */
  readonly use: (stage: Stage | null) => void;
  /** How many pictures have been drawn since the start. */
  readonly frames: () => number;
}

type OnFrame = (state: AppState, folios: readonly FolioDraw[]) => void;

const pixels = (): number => innerWidth * innerHeight * devicePixelRatio ** 2;

const supplyFrom = (stage: Stage, state: AppState): Supply => {
  const has = (work: number): boolean => stage.store.get(work, 'card') !== null;
  const front = wishesOf(state)[0]!.work;
  return {
    has,
    hasScan: (work) => stage.store.get(work, 'full') !== null,
    readyToStart: stage.hasWords() && has(front) && stage.store.get(front, 'letters') !== null,
  };
};

/** The one place that holds the state, and the loop that runs only while something changes. */
export const createMachine = (start: AppState, onFrame: OnFrame): Machine => {
  let state = start;
  let folios = foliosOf(state);
  let stage: Stage | null = null;
  let drawn: AppState | null = null;
  let pace = startPace(pixels());
  let request = 0;
  let last = 0;
  let frames = 0;

  const qualityNow = (): number =>
    state.intro.brush < 1 ? Math.min(pace.quality, introQuality(pixels())) : pace.quality;

  const frame = (now: number): void => {
    request = 0;
    if (!stage) return;
    const ms = last ? now - last : 16.7;
    last = now;
    const uploading = stage.store.pump();
    state = tick(state, supplyFrom(stage, state), now, ms / 1000);
    folios = foliosOf(state);
    stage.store.want(wishesOf(state));
    const still = !uploading && drawn !== null && isStill(state, drawn);
    if (!uploading && state.intro.brush >= 1) pace = tickPace(pace, ms);
    stage.renderer.draw(sceneOf(state, folios, now / 1000), still ? 1 : qualityNow());
    drawn = state;
    frames += 1;
    onFrame(state, folios);
    if (still) last = 0;
    else wake();
  };

  function wake(): void {
    if (!request && stage) request = requestAnimationFrame(frame);
  }

  return {
    state: () => state,
    folios: () => folios,
    send: (change) => {
      const next = change(state);
      if (next === state) return;
      state = next;
      wake();
    },
    wake,
    redraw: () => {
      cancelAnimationFrame(request);
      frame(last || performance.now());
    },
    use: (next) => {
      stage = next;
      [drawn, last] = [null, 0];
      wake();
    },
    frames: () => frames,
  };
};
