import type { WordSheet } from '../core/name.ts';
import type { Work } from '../core/types.ts';
import { fetchBitmap } from './bitmap.ts';
import { textureFromBitmap, type Gl } from './gl.ts';
import { bind, createKit, UNIT } from './kit.ts';
import { createRenderer, type Renderer } from './renderer.ts';
import { createStore, type Store } from './store.ts';

/** Everything that lives on the graphics card. When a device takes that away, a new one is made. */
export interface Stage {
  readonly renderer: Renderer;
  readonly store: Store;
  /** True once the letters of her name have arrived. */
  readonly hasWords: () => boolean;
}

export interface StageParts {
  readonly gl: Gl;
  readonly works: readonly Work[];
  readonly sheet: WordSheet;
  readonly wordsUrl: string;
  readonly base: string;
  /** Memory for pictures on the graphics card, in megabytes. */
  readonly room: number;
  /** Called when a picture has arrived. */
  readonly onChange: () => void;
}

const TRIES = 3;

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

const fetchWords = async (url: string, left = TRIES): Promise<ImageBitmap> => {
  try {
    return await fetchBitmap(url);
  } catch (error) {
    if (left <= 1) throw error;
    await wait(700);
    return fetchWords(url, left - 1);
  }
};

export const createStage = (parts: StageParts): Stage => {
  const { gl, works, sheet, wordsUrl, base, room, onChange } = parts;
  const store = createStore(gl, works, base, room, onChange);
  const kit = createKit(gl, sheet, works, store);
  const renderer = createRenderer(kit);
  let words = false;
  fetchWords(wordsUrl)
    .then((bitmap) => {
      if (!gl.isContextLost()) bind(gl, UNIT.uWords, textureFromBitmap(gl, bitmap, { grey: true }));
      bitmap.close();
      words = true;
      onChange();
    })
    // the deck works without them, so this is no reason to stop
    .catch((error: unknown) => console.warn('The letters of her name did not arrive.', error));
  return { renderer, store, hasWords: () => words };
};
