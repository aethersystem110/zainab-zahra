/**
 * Downloads that a script in the head of the page began before this one arrived, by address. A
 * <link rel="preload"> would do the same in most browsers, but Safari then loads every file twice.
 */
const begun = (globalThis as { early?: Map<string, Promise<Response>> }).early ?? new Map<string, Promise<Response>>();

/** When nothing at all has arrived for this long, the line is dead, even if the browser goes on waiting. */
const SILENCE_MS = 10_000;
const LOOK_MS = 1000;

/** When the last bit of any picture arrived. One that waits behind another has not been forgotten. */
let heard = -Infinity;
const hear = (): void => {
  heard = performance.now();
};

/** Fails when the line goes dead. `done` ends the watch. */
const silence = (url: string): { readonly falls: Promise<never>; readonly done: () => void } => {
  const since = performance.now();
  let timer: ReturnType<typeof setInterval> | undefined;
  const falls = new Promise<never>((_, fail) => {
    timer = setInterval(() => {
      if (performance.now() - Math.max(since, heard) > SILENCE_MS) fail(new Error(`${url} stopped arriving.`));
    }, LOOK_MS);
  });
  return { falls, done: () => clearInterval(timer) };
};

const readAll = async (answer: Response, falls: Promise<never>): Promise<Blob> => {
  if (!answer.body) return answer.blob();
  const reader = answer.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), falls]);
      if (done) return new Blob(parts, { type: answer.headers.get('content-type') ?? '' });
      parts.push(value);
      hear();
    }
  } catch (error) {
    // the head of the page began this one, so only this gives its line back
    reader.cancel(error).catch(() => undefined);
    throw error;
  }
};

/** A picture from the network, with its colours as they are in the file. */
export const fetchBitmap = async (url: string, signal?: AbortSignal): Promise<ImageBitmap> => {
  const stop = new AbortController();
  signal?.addEventListener('abort', () => stop.abort(signal.reason), { signal: stop.signal });
  const ask = (): Promise<Response> => fetch(url, { signal: stop.signal });
  const early = begun.get(url);
  begun.delete(url);
  const { falls, done } = silence(url);
  try {
    const answer = await Promise.race([early ? early.catch(ask) : ask(), falls]);
    if (!answer.ok) throw new Error(`${url} answered ${answer.status}.`);
    hear();
    const picture = await readAll(answer, falls);
    return await createImageBitmap(picture, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } finally {
    done();
    // nothing happens to a download that is complete; one that hangs gives its line back
    stop.abort();
  }
};
