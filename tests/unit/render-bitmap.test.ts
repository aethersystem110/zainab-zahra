import { afterEach, describe, expect, it, vi } from 'vitest';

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
    const { get, fetched } = await load();
    const { signal } = new AbortController();
    await get(signal);
    expect(fetched).toHaveBeenCalledWith(URL_OF_CARD, { signal });
  });

  it('does not take an error page for a picture', async () => {
    const { get } = await load(new Map([[URL_OF_CARD, Promise.resolve(answer('Not found', 404))]]));
    await expect(get()).rejects.toThrow(`${URL_OF_CARD} answered 404.`);
  });
});
