import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const URL_OF_CARD = '/zainab-zahra/art/tiger-hunt/card.webp';
const answer = (text: string, status = 200): Response => new Response(text, { status });

/** The module reads what the head of the page has begun once, when it is loaded. */
const load = async (early?: ReadonlyMap<string, Promise<Response>>) => {
  vi.resetModules();
  vi.stubGlobal('early', early);
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({ text: await blob.text() }));
  const fetched = vi.fn(async () => answer('from the network'));
  vi.stubGlobal('fetch', fetched);
  const { fetchBitmap } = await import('../../src/render/bitmap.ts');
  const get = async (signal?: AbortSignal): Promise<unknown> => fetchBitmap(URL_OF_CARD, signal);
  return { get, fetched };
};

afterEach(() => vi.unstubAllGlobals());

describe('fetchBitmap', () => {
  it('takes over a download that the head of the page has begun, once', async () => {
    const { get, fetched } = await load(new Map([[URL_OF_CARD, Promise.resolve(answer('begun early'))]]));
    expect(await get()).toEqual({ text: 'begun early' });
    expect(fetched).not.toHaveBeenCalled();
    expect(await get()).toEqual({ text: 'from the network' });
  });

  it('asks again at once when the early download has failed', async () => {
    const { get, fetched } = await load(new Map([[URL_OF_CARD, Promise.reject(new TypeError('offline'))]]));
    expect(await get()).toEqual({ text: 'from the network' });
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('works on a page that has begun nothing, and can be stopped', async () => {
    const { get } = await load();
    vi.stubGlobal('fetch', (_: string, { signal }: { signal: AbortSignal }) =>
      new Promise((_done, fail) => signal.addEventListener('abort', () => fail(signal.reason as Error))));
    const stop = new AbortController();
    const picture = get(stop.signal);
    stop.abort(new Error('not needed any more'));
    await expect(picture).rejects.toThrow('not needed any more');
  });

  it('does not take an error page for a picture', async () => {
    const { get } = await load(new Map([[URL_OF_CARD, Promise.resolve(answer('Not found', 404))]]));
    await expect(get()).rejects.toThrow(`${URL_OF_CARD} answered 404.`);
  });
});

describe('a line that goes dead', () => {
  /** A picture of which only these pieces arrive, one every `ms`. */
  const pieces = (count: number, ms: number, ends = true) => {
    const cancelled = vi.fn();
    let timer: ReturnType<typeof setInterval>;
    const body = new ReadableStream<Uint8Array>({
      start: (line) => {
        let sent = 0;
        timer = setInterval(() => {
          sent += 1;
          line.enqueue(new Uint8Array([64 + sent]));
          if (sent < count) return;
          clearInterval(timer);
          if (ends) line.close();
        }, ms);
      },
      cancel: () => {
        clearInterval(timer);
        cancelled();
      },
    });
    return { answer: new Response(body), cancelled };
  };

  const settled = (picture: Promise<unknown>): Promise<unknown> => picture.catch((error: Error) => error.message);

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is given up when nothing answers', async () => {
    const { get } = await load();
    let given: AbortSignal | undefined;
    vi.stubGlobal('fetch', (_: string, { signal }: { signal: AbortSignal }) => {
      given = signal;
      return new Promise(() => undefined);
    });
    const picture = settled(get());
    await vi.advanceTimersByTimeAsync(9000);
    expect(given!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await picture).toBe(`${URL_OF_CARD} stopped arriving.`);
    expect(given!.aborted).toBe(true);
  });

  it('is given up in the middle of a picture, also of one the head of the page has begun', async () => {
    const { answer: half, cancelled } = pieces(3, 1000, false);
    const { get } = await load(new Map([[URL_OF_CARD, Promise.resolve(half)]]));
    const picture = settled(get());
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await picture).toBe(`${URL_OF_CARD} stopped arriving.`);
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it('is not mistaken for a slow one', async () => {
    const { get } = await load(new Map([[URL_OF_CARD, Promise.resolve(pieces(6, 8000).answer)]]));
    const picture = get();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await picture).toEqual({ text: 'ABCDEF' });
  });

  it('is not dead while another picture arrives on it', async () => {
    const { get } = await load();
    const answers = [pieces(5, 5000).answer, pieces(1, 24_000).answer];
    vi.stubGlobal('fetch', async () => answers.shift());
    const both = Promise.all([get(), get()]);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(await both).toEqual([{ text: 'ABCDE' }, { text: 'A' }]);
  });
});
