/**
 * Downloads that a script in the head of the page began before this one arrived, by address. A
 * <link rel="preload"> would do the same in most browsers, but Safari then loads every file twice.
 */
const begun = (globalThis as { early?: Map<string, Promise<Response>> }).early ?? new Map<string, Promise<Response>>();

/** A picture from the network, with its colours as they are in the file. */
export const fetchBitmap = async (url: string, signal?: AbortSignal): Promise<ImageBitmap> => {
  const ask = (): Promise<Response> => fetch(url, { signal: signal ?? null });
  const early = begun.get(url);
  begun.delete(url);
  const answer = await (early ? early.catch(ask) : ask());
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}.`);
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
};
