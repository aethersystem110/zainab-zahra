import type { WordSheet } from '../core/name.ts';
import type { Work } from '../core/types.ts';
import { untilThere } from './again.ts';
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
  /** The graphics card is gone, and with it everything here. Nothing is loaded any more. */
  readonly end: () => void;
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

export const createStage = (parts: StageParts): Stage => {
  const { gl, works, sheet, wordsUrl, base, room, onChange } = parts;
  const store = createStore(gl, works, base, room, onChange);
  const kit = createKit(gl, sheet, works, store);
  const renderer = createRenderer(kit);
  const ended = new AbortController();
  let words = false;
  const write = async (): Promise<void> => {
    const bitmap = await untilThere(() => fetchBitmap(wordsUrl, ended.signal), ended.signal);
    if (!bitmap) return;
    if (!ended.signal.aborted) {
      bind(gl, UNIT.uWords, textureFromBitmap(gl, bitmap, { grey: true }));
      words = true;
      onChange();
    }
    bitmap.close();
  };
  void write();
  const end = (): void => {
    ended.abort();
    store.end();
  };
  return { renderer, store, hasWords: () => words, end };
};
