import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Work } from '../../src/core/types.ts';
import type { Gl } from '../../src/render/gl.ts';
import { roomFor, thatFit, weightsOf } from '../../src/render/room.ts';
import { createStore, type Wish } from '../../src/render/store.ts';
import { worksOf } from './app.fixture.ts';

/** A graphics card that counts its textures and accepts everything else. */
const fakeCard = (isLost: () => boolean = () => false) => {
  const alive = new Set<object>();
  const known: Readonly<Record<string, unknown>> = {
    isContextLost: isLost,
    getExtension: () => null,
    createTexture: () => {
      const texture = {};
      alive.add(texture);
      return texture;
    },
    deleteTexture: (texture: object) => alive.delete(texture),
  };
  const gl = new Proxy({}, { get: (_, name) => known[String(name)] ?? (/^[A-Z]/.test(String(name)) ? 1 : () => undefined) });
  return { gl: gl as Gl, alive };
};

const works = worksOf(12);
const sizeOf = (url: string): readonly [number, number] => {
  const [index, part] = url.split('/') as [string, string];
  const work = works[Number(index)]!;
  return part === 'card' ? work.cardPixels : part === 'full' ? work.fullPixels : [1100, 1100];
};

const fetched = new Map<string, number>();
const requests = (): number => [...fetched.values()].reduce((sum, times) => sum + times, 0);
let line: 'works' | 'dead' = 'works';
/** The window, as far as the store listens to it. */
let sky = new EventTarget();

beforeEach(() => {
  fetched.clear();
  [line, sky] = ['works', new EventTarget()];
  vi.stubGlobal('addEventListener', sky.addEventListener.bind(sky));
  vi.stubGlobal('fetch', async (url: string) => {
    fetched.set(url, (fetched.get(url) ?? 0) + 1);
    if (line === 'dead') throw new TypeError('Failed to fetch');
    return { ok: true, blob: async () => url };
  });
  vi.stubGlobal('createImageBitmap', async (url: string) => {
    const [width, height] = sizeOf(url);
    return { width, height, close: () => undefined };
  });
  const pen = {
    drawImage: () => undefined,
    getImageData: (_x: number, _y: number, width: number, height: number) =>
      ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
});
afterEach(() => vi.unstubAllGlobals());

/** What an opened painting asks for on a deck of twelve. */
const opened = (front: number): readonly Wish[] => {
  const at = (offset: number): number => (front + offset + 12) % 12;
  return [
    { work: at(0), part: 'card', turn: 0 }, { work: at(0), part: 'letters', turn: 0 }, { work: at(0), part: 'full', turn: 1 },
    { work: at(1), part: 'card', turn: 1 },
    ...[2, -1, 3, 4, 5, 6].map((offset): Wish => ({ work: at(offset), part: 'card', turn: 2 })),
    ...[1, -1, 2].map((offset): Wish => ({ work: at(offset), part: 'letters', turn: 2 })),
  ];
};

const megabytes = (list: readonly Wish[], from: readonly Work[] = works): number =>
  list.reduce((sum, wish) => sum + weightsOf(from)(wish), 0);

describe('which pictures are kept', () => {
  test('a phone is asked for no more than it may keep, the most urgent first', () => {
    const wishes = opened(3);
    const fit = thatFit(wishes, weightsOf(works), roomFor(true));
    expect(megabytes(wishes)).toBeGreaterThan(roomFor(true));
    expect(megabytes(fit)).toBeLessThanOrEqual(roomFor(true));
    expect(fit.slice(0, 5)).toEqual(wishes.slice(0, 5));
    expect(fit).toEqual(wishes.filter((wish) => fit.includes(wish)));
  });

  test('a computer keeps everything that is asked for', () => {
    expect(thatFit(opened(3), weightsOf(works), roomFor(false))).toEqual(opened(3));
  });

  test('the painting in front is always kept, however large it is', () => {
    expect(thatFit(opened(3), () => 500, 110)).toEqual(opened(3).slice(0, 1));
    expect(thatFit([], () => 500, 110)).toEqual([]);
  });
});

describe('the pictures on the graphics card', () => {
  const quiet = async (store: ReturnType<typeof createStore>, wishes: readonly Wish[]): Promise<void> => {
    for (let i = 0; i < 60; i += 1) {
      store.want(wishes);
      await new Promise((done) => setTimeout(done, 0));
      store.pump();
    }
  };

  test('nothing is loaded twice while an opened painting is looked at on a phone', async () => {
    const { gl } = fakeCard();
    const store = createStore(gl, works, '', roomFor(true), () => undefined);
    await quiet(store, opened(3));
    expect([...fetched].filter(([, times]) => times > 1)).toEqual([]);
    expect(store.get(3, 'card') && store.get(3, 'letters') && store.get(3, 'full')).toBeTruthy();
    expect(store.get(4, 'card')).toBeTruthy();
  });

  test('a visitor who opens one painting after the other never fills the graphics card', async () => {
    const { gl, alive } = fakeCard();
    const store = createStore(gl, works, '', roomFor(true), () => undefined);
    const small = alive.size + works.length;
    for (let front = 0; front < 12; front += 1) {
      await quiet(store, opened(front));
      const kept = works.flatMap((_, work) => (['card', 'letters', 'full'] as const).map((part): Wish => ({ work, part, turn: 0 })))
        .filter(({ work, part }) => store.get(work, part));
      expect(megabytes(kept)).toBeLessThanOrEqual(roomFor(true));
      expect(alive.size).toBeLessThanOrEqual(small + kept.length);
      expect(store.get(front, 'full')).toBeTruthy();
    }
  });

  test('a card that holds every pixel of a painting is its scan as well, so the closest view is as sharp as any', async () => {
    const { gl } = fakeCard();
    const small = works.map((work, i) => (i === 3 ? { ...work, fullPixels: work.cardPixels } : work));
    const store = createStore(gl, small, '', roomFor(true), () => undefined);
    expect(store.get(3, 'full')).toBeNull();
    await quiet(store, opened(3).filter(({ part }) => part !== 'full'));
    expect(store.get(3, 'full')).toBeTruthy();
    expect(store.get(3, 'full')).toBe(store.get(3, 'card'));
    // any other painting still waits for its own
    expect(store.get(4, 'card')).toBeTruthy();
    expect(store.get(4, 'full')).toBeNull();
  });
});

describe('who gets the line', () => {
  /** Pictures arrive only when the test says so. */
  const slowLine = () => {
    const waiting = new Map<string, () => void>();
    vi.stubGlobal('fetch', (url: string, { signal }: { signal: AbortSignal }) => new Promise((arrive, fail) => {
      fetched.set(url, (fetched.get(url) ?? 0) + 1);
      waiting.set(url, () => arrive({ ok: true, blob: async () => url }));
      signal.addEventListener('abort', () => {
        waiting.delete(url);
        fail(signal.reason as Error);
      });
    }));
    const store = createStore(fakeCard().gl, works, '', roomFor(false), () => undefined);
    const rest = (): Promise<void> => new Promise((done) => setTimeout(done, 5));
    return {
      onLine: (): readonly string[] => [...waiting.keys()],
      want: async (wishes: readonly Wish[]): Promise<void> => {
        store.want(wishes);
        await rest();
      },
      arrives: async (...urls: readonly string[]): Promise<void> => {
        for (const url of urls) {
          waiting.get(url)!();
          waiting.delete(url);
        }
        await rest();
      },
    };
  };

  test('the painting one looks at has it alone, then its scan beside the next painting, then the others', async () => {
    const { onLine, want, arrives } = slowLine();
    await want(opened(3));
    expect(onLine()).toEqual(['3/card', '3/letters']);
    await arrives('3/letters');
    expect(onLine()).toEqual(['3/card']);
    await arrives('3/card');
    expect(onLine()).toEqual(['3/full', '4/card']);
    await arrives('4/card');
    expect(onLine()).toEqual(['3/full']);
    await arrives('3/full');
    expect(onLine()).toEqual(['5/card', '2/card', '6/card']);
  });

  test('a painting one goes to takes the place of others, and the next one its own', async () => {
    const { onLine, want, arrives } = slowLine();
    const deck = (front: number): readonly Wish[] => opened(front).filter(({ part }) => part !== 'full');
    await want(deck(3));
    await arrives('3/card', '3/letters');
    await arrives('4/card');
    expect(onLine()).toEqual(['5/card', '2/card', '6/card']);
    for (let frame = 0; frame < 4; frame += 1) await want(deck(8));
    expect(onLine()).toHaveLength(3);
    expect(onLine()).toEqual(expect.arrayContaining(['8/card', '8/letters']));
    await arrives('8/card', '8/letters');
    expect(onLine()).toContain('9/card');
  });

  test('a scan nobody looks at any more is given up', async () => {
    const { onLine, want, arrives } = slowLine();
    await want(opened(3));
    await arrives('3/card', '3/letters');
    expect(onLine()).toContain('3/full');
    await want(opened(4));
    expect(onLine()).not.toContain('3/full');
    expect(onLine()).toContain('4/card');
  });
});

describe('a weak connection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const wishes = opened(3).slice(0, 2);
  const inDeadSpot = async () => {
    line = 'dead';
    const onChange = vi.fn();
    const store = createStore(fakeCard().gl, works, '', roomFor(true), onChange);
    store.want(wishes);
    await vi.advanceTimersByTimeAsync(100);
    return { store, onChange };
  };

  test('pictures that did not arrive are asked for again without anybody touching the page', async () => {
    const { store, onChange } = await inDeadSpot();
    expect(requests()).toBe(2);
    line = 'works';
    await vi.advanceTimersByTimeAsync(8200);
    expect([requests(), onChange.mock.calls.length]).toEqual([4, 2]);
    expect(store.get(3, 'card') && store.get(3, 'letters')).toBeTruthy();
  });

  test('the first time almost at once, because a phone that changes its network loses everything on its way', async () => {
    const { store } = await inDeadSpot();
    line = 'works';
    await vi.advanceTimersByTimeAsync(700);
    expect(store.get(3, 'card') && store.get(3, 'letters')).toBeTruthy();
  });

  test('they are asked for less and less often', async () => {
    await inDeadSpot();
    await vi.advanceTimersByTimeAsync(3200);
    expect(requests()).toBeGreaterThanOrEqual(6);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(requests()).toBeGreaterThan(8);
    expect(requests()).toBeLessThan(24);
  });

  test('and at once when the phone finds the network again', async () => {
    const { store } = await inDeadSpot();
    line = 'works';
    sky.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(20);
    expect(store.get(3, 'card')).toBeTruthy();
  });
});

describe('when the graphics card is taken away', () => {
  const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 5));

  test('nothing is loaded any more, whether or not the store has been told', async () => {
    for (const told of [true, false]) {
      fetched.clear();
      let lost = false;
      const { gl, alive } = fakeCard(() => lost);
      const store = createStore(gl, works, '', roomFor(true), () => undefined);
      const before = alive.size;
      store.want(opened(3));
      lost = true;
      if (told) store.end();
      for (let i = 0; i < 20; i += 1) await pause();
      store.want(opened(4));
      await pause();
      expect(requests(), `told: ${told}`).toBeLessThanOrEqual(3);
      expect(alive.size).toBe(before);
    }
  });

  test('a picture that arrives when the card is back does not go to the old store', async () => {
    const { gl, alive } = fakeCard();
    const store = createStore(gl, works, '', roomFor(true), () => undefined);
    const before = alive.size;
    store.want(opened(3));
    store.end();
    await pause();
    sky.dispatchEvent(new Event('online'));
    await pause();
    expect([requests(), alive.size]).toEqual([2, before]);
  });
});
