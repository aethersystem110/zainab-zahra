import { isLargerThanCard } from '../core/cards.ts';
import type { Work } from '../core/types.ts';
import { SEED_H, SEED_W } from '../core/types.ts';
import { pauseAfter } from './again.ts';
import { fetchBitmap } from './bitmap.ts';
import { flowOf, FLOW_WIDTH } from './flow.ts';
import { slowUpload, textureFromBitmap, textureFromBytes, type Gl, type SlowUpload } from './gl.ts';
import { megabytesOf, thatFit, weightsOf } from './room.ts';

export type Part = 'card' | 'letters' | 'full';

export interface Wish {
  readonly work: number;
  readonly part: Part;
  /** It waits until nothing with an earlier turn is on its way. So the line belongs to what one is looking at. */
  readonly turn: number;
}

export interface Store {
  /** The finished picture, or null while it is still on its way. */
  readonly get: (work: number, part: Part) => WebGLTexture | null;
  /** The tiny colour picture that is in the page from the start. */
  readonly seed: (work: number) => WebGLTexture;
  readonly flow: (work: number) => WebGLTexture;
  /** Says what is needed, the most urgent first. Anything not named may be thrown away, and what does not fit is not loaded. */
  readonly want: (wishes: readonly Wish[]) => void;
  /** Hands the next strip of a large picture to the graphics card. True while there is more to do. */
  readonly pump: () => boolean;
  /** The graphics card is gone, and with it everything here. Nothing is loaded any more. */
  readonly end: () => void;
}

/** Pictures on their way at the same time. */
const LANES = 3;

interface Failure {
  readonly times: number;
  readonly until: number;
}

interface Held {
  readonly texture: WebGLTexture;
  readonly megabytes: number;
}

interface Slow {
  readonly key: string;
  readonly upload: SlowUpload;
  readonly bitmap: ImageBitmap;
  readonly megabytes: number;
}

const keyOf = ({ part, work }: Pick<Wish, 'part' | 'work'>): string => `${part}:${work}`;
const sum = (parts: Iterable<{ readonly megabytes: number }>): number =>
  [...parts].reduce((total, { megabytes }) => total + megabytes, 0);

const seedBytes = (seed: string): Uint8Array<ArrayBuffer> => {
  const rgb = Uint8Array.from(atob(seed), (c) => c.charCodeAt(0));
  const out = new Uint8Array(SEED_W * SEED_H * 4).fill(255);
  for (let i = 0; i < SEED_W * SEED_H; i++) out.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
  return out;
};

const pixelsOf = (bitmap: ImageBitmap): ImageData => {
  const h = Math.max(2, Math.round((FLOW_WIDTH * bitmap.height) / bitmap.width));
  const canvas = Object.assign(document.createElement('canvas'), { width: FLOW_WIDTH, height: h });
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('The browser refused a small drawing surface.');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(bitmap, 0, 0, FLOW_WIDTH, h);
  return pen.getImageData(0, 0, FLOW_WIDTH, h);
};

export const createStore = (
  gl: Gl,
  works: readonly Work[],
  base: string,
  room: number,
  onChange: () => void,
): Store => {
  const held = new Map<string, Held>();
  const loading = new Map<string, AbortController>();
  const failed = new Map<string, Failure>();
  const ended = new AbortController();
  const flows = new Map<number, WebGLTexture>();
  const still = textureFromBytes(gl, 1, 1, new Uint8Array([128, 128, 0, 255]));
  const seeds = works.map((w) => textureFromBytes(gl, SEED_W, SEED_H, seedBytes(w.seed)));
  const weigh = weightsOf(works);
  let wishes: readonly Wish[] = [];
  let slow: readonly Slow[] = [];

  /** The scan of a small detail has no more pixels than its card. It is never loaded, because the card can stand in for it. */
  const fileFor = (work: number, part: Part): Part => (part === 'full' && !isLargerThanCard(works[work]!) ? 'card' : part);

  const drop = (key: string): void => {
    const gone = held.get(key);
    if (gone) gl.deleteTexture(gone.texture);
    held.delete(key);
  };

  /** Throws out what nobody asks for any more, the oldest first. There is always room for what is wanted. */
  const makeRoom = (): void => {
    const wanted = new Set(wishes.map(keyOf));
    let taken = sum(held.values()) + sum(slow);
    for (const [key, { megabytes }] of [...held]) {
      if (taken <= room) return;
      if (wanted.has(key)) continue;
      taken -= megabytes;
      drop(key);
    }
  };

  const keep = (wish: Wish, bitmap: ImageBitmap): void => {
    const key = keyOf(wish);
    const megabytes = megabytesOf(bitmap.width, bitmap.height);
    if (wish.part === 'card' && !flows.has(wish.work)) {
      const small = pixelsOf(bitmap);
      flows.set(wish.work, textureFromBytes(gl, small.width, small.height, flowOf(small.data, small.width, small.height)));
    }
    if (wish.part === 'full') {
      slow = [...slow, { key, upload: slowUpload(gl, bitmap), bitmap, megabytes }];
      makeRoom();
      return;
    }
    held.set(key, { texture: textureFromBitmap(gl, bitmap, { mips: true }), megabytes });
    bitmap.close();
    makeRoom();
  };

  const end = (): void => {
    ended.abort();
    wishes = [];
    for (const stop of loading.values()) stop.abort();
  };

  const tryAgain = (key: string): void => {
    const times = (failed.get(key)?.times ?? 0) + 1;
    const pause = pauseAfter(times);
    failed.set(key, { times, until: performance.now() + pause });
    setTimeout(next, pause + 50);
  };

  const load = async (wish: Wish): Promise<void> => {
    const key = keyOf(wish);
    const stop = new AbortController();
    loading.set(key, stop);
    try {
      const bitmap = await fetchBitmap(`${base}${works[wish.work]!.files[wish.part]}`, stop.signal);
      if (gl.isContextLost()) end();
      if (ended.signal.aborted) return bitmap.close();
      failed.delete(key);
      keep(wish, bitmap);
      onChange();
    } catch (error) {
      if (stop.signal.aborted) return;
      tryAgain(key);
      console.warn(`A picture did not arrive (${key}).`, error);
    } finally {
      loading.delete(key);
      next();
    }
  };

  const missing = (wish: Wish): boolean => {
    const key = keyOf(wish);
    const tired = performance.now() < (failed.get(key)?.until ?? 0);
    return !held.has(key) && !loading.has(key) && !tired && !slow.some((s) => s.key === key);
  };

  /** The most urgent picture that is not here yet, once its turn has come. */
  const nextWish = (): Wish | null => {
    const wish = wishes.find(missing);
    const mustWait = wishes.some((other) => wish && other.turn < wish.turn && loading.has(keyOf(other)));
    return wish && !mustWait ? wish : null;
  };

  function next(): void {
    while (loading.size < LANES) {
      const wish = nextWish();
      if (!wish) return;
      void load(wish);
    }
  }

  /** When every lane is taken, the least urgent picture gives its place to what one is looking at. */
  const makeWay = (): void => {
    const urgent = nextWish();
    if (!urgent || loading.size < LANES) return;
    const turnOf = (key: string): number => wishes.find((wish) => keyOf(wish) === key)?.turn ?? Infinity;
    const last = [...loading.keys()].reduce((a, b) => (turnOf(b) > turnOf(a) ? b : a));
    if (turnOf(last) > urgent.turn) loading.get(last)?.abort();
  };

  // back from a dead spot
  addEventListener('online', () => {
    failed.clear();
    next();
  }, { signal: ended.signal });

  return {
    end,
    get: (work, part) => held.get(keyOf({ work, part: fileFor(work, part) }))?.texture ?? null,
    seed: (work) => seeds[work]!,
    flow: (work) => flows.get(work) ?? still,
    want: (list) => {
      if (ended.signal.aborted) return;
      wishes = thatFit(list, weigh, room);
      const keys = new Set(wishes.map(keyOf));
      // a large scan that is no longer needed should not hold up the small pictures
      for (const [key, stop] of loading) if (key.startsWith('full') && !keys.has(key)) stop.abort();
      makeWay();
      next();
    },
    pump: () => {
      const first = slow[0];
      if (!first) return false;
      if (first.upload.next()) {
        held.set(first.key, { texture: first.upload.texture, megabytes: first.megabytes });
        first.bitmap.close();
        slow = slow.slice(1);
        makeRoom();
      }
      return true;
    },
  };
};
