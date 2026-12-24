/**
 * A picture that did not arrive is asked for again almost at once: when a phone changes from one network to
 * another, everything on its way is lost at that moment. Each time it fails the pause is four times as long.
 */
const AGAIN_MS = 600;
const LONGEST_PAUSE_MS = 120_000;

/** How long to wait after a picture has failed this many times in a row. */
export const pauseAfter = (times: number): number => Math.min(LONGEST_PAUSE_MS, AGAIN_MS * 4 ** (times - 1));

/** Waits, but no longer than until the phone has found the network again. */
const waitForLine = (ms: number, ended: AbortSignal): Promise<void> =>
  new Promise((done) => {
    const go = new AbortController();
    const timer = setTimeout(() => go.abort(), ms);
    addEventListener('online', () => go.abort(), { signal: go.signal });
    ended.addEventListener('abort', () => go.abort(), { signal: go.signal });
    go.signal.addEventListener('abort', () => {
      clearTimeout(timer);
      done();
    });
  });

/** Asks until there is an answer. Null when the end comes first. */
export const untilThere = async <T>(ask: () => Promise<T>, ended: AbortSignal, failed = 0): Promise<T | null> => {
  try {
    return await ask();
  } catch (error) {
    if (ended.aborted) return null;
    console.warn('Something did not arrive and is asked for again.', error);
    await waitForLine(pauseAfter(failed + 1), ended);
    return ended.aborted ? null : untilThere(ask, ended, failed + 1);
  }
};
