import type { Work } from '../core/types.ts';
import { SEED_H, SEED_W } from '../core/types.ts';
import { fetchBitmap } from './bitmap.ts';
import { flowOf, FLOW_WIDTH } from './flow.ts';
import { slowUpload, textureFromBitmap, textureFromBytes, type Gl, type SlowUpload } from './gl.ts';

export type Part = 'card' | 'letters' | 'full';

export interface Wish {
  readonly work: number;
  readonly part: Part;
}

export interface Store {
  /** The finished picture, or null while it is still on its way. */
  readonly get: (work: number, part: Part) => WebGLTexture | null;
  /** The tiny colour picture that is in the page from the start. */
  readonly seed: (work: number) => WebGLTexture;
  readonly flow: (work: number) => WebGLTexture;
  /** Says what is needed, the most urgent first. Anything not named may be thrown away. */
  readonly want: (wishes: readonly Wish[]) => void;
  /** Hands the next strip of a large picture to the graphics card. True while there is more to do. */
  readonly pump: () => boolean;
}

/** Pictures on their way at the same time. */
const LANES = 3;
/** Memory for pictures on the graphics card, in megabytes. */
export const budgetFor = (handheld: boolean): number => (handheld ? 110 : 230);

interface Held {
  readonly texture: WebGLTexture;
  readonly megabytes: number;
}

interface Slow {
  readonly key: string;
  readonly upload: SlowUpload;
  readonly bitmap: ImageBitmap;
}

const keyOf = (wish: Wish): string => `${wish.part}:${wish.work}`;
const weightOf = (bitmap: ImageBitmap): number => (bitmap.width * bitmap.height * 4 * 1.34) / 1e6;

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
  megabytes: number,
  onChange: () => void,
): Store => {
  const held = new Map<string, Held>();
  const loading = new Map<string, AbortController>();
  const failed = new Map<string, number>();
  const flows = new Map<number, WebGLTexture>();
  const still = textureFromBytes(gl, 1, 1, new Uint8Array([128, 128, 0, 255]));
  const seeds = works.map((w) => textureFromBytes(gl, SEED_W, SEED_H, seedBytes(w.seed)));
  let wishes: readonly Wish[] = [];
  let slow: readonly Slow[] = [];

  const drop = (key: string): void => {
    const gone = held.get(key);
    if (gone) gl.deleteTexture(gone.texture);
    held.delete(key);
  };

  /** Throws out what nobody asked for, the oldest first, then what is wanted least. */
  const makeRoom = (): void => {
    const wanted = wishes.map(keyOf);
    const order = [...held.keys()].filter((k) => !wanted.includes(k));
    const spare = [...order, ...wanted.filter((k) => held.has(k)).reverse()];
    let total = [...held.values()].reduce((sum, h) => sum + h.megabytes, 0);
    for (const key of spare.slice(0, -1)) {
      if (total <= megabytes) return;
      total -= held.get(key)!.megabytes;
      drop(key);
    }
  };

  const keep = (wish: Wish, bitmap: ImageBitmap): void => {
    const key = keyOf(wish);
    if (wish.part === 'card' && !flows.has(wish.work)) {
      const small = pixelsOf(bitmap);
      flows.set(wish.work, textureFromBytes(gl, small.width, small.height, flowOf(small.data, small.width, small.height)));
    }
    if (wish.part === 'full') {
      slow = [...slow, { key, upload: slowUpload(gl, bitmap), bitmap }];
      return;
    }
    held.set(key, { texture: textureFromBitmap(gl, bitmap, { mips: true }), megabytes: weightOf(bitmap) });
    bitmap.close();
    makeRoom();
  };

  const load = async (wish: Wish): Promise<void> => {
    const key = keyOf(wish);
    const stop = new AbortController();
    loading.set(key, stop);
    try {
      const bitmap = await fetchBitmap(`${base}${works[wish.work]!.files[wish.part]}`, stop.signal);
      if (gl.isContextLost()) return bitmap.close();
      keep(wish, bitmap);
      onChange();
    } catch (error) {
      if (stop.signal.aborted) return;
      failed.set(key, performance.now());
      console.warn(`A picture did not arrive (${key}).`, error);
    } finally {
      loading.delete(key);
      next();
    }
  };

  const missing = (wish: Wish): boolean => {
    const key = keyOf(wish);
    const failure = failed.get(key);
    const tired = failure !== undefined && performance.now() - failure < 8000;
    return !held.has(key) && !loading.has(key) && !tired && !slow.some((s) => s.key === key);
  };

  function next(): void {
    while (loading.size < LANES) {
      const wish = wishes.find(missing);
      if (!wish) return;
      void load(wish);
    }
  }

  return {
    get: (work, part) => held.get(`${part}:${work}`)?.texture ?? null,
    seed: (work) => seeds[work]!,
    flow: (work) => flows.get(work) ?? still,
    want: (list) => {
      wishes = list;
      const keys = new Set(list.map(keyOf));
      // a large scan that is no longer needed should not hold up the small pictures
      for (const [key, stop] of loading) if (key.startsWith('full') && !keys.has(key)) stop.abort();
      next();
    },
    pump: () => {
      const first = slow[0];
      if (!first) return false;
      if (first.upload.next()) {
        held.set(first.key, { texture: first.upload.texture, megabytes: weightOf(first.bitmap) });
        first.bitmap.close();
        slow = slow.slice(1);
        makeRoom();
      }
      return true;
    },
  };
};
