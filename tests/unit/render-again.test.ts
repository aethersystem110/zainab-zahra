import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { pauseAfter, untilThere } from '../../src/render/again.ts';

let sky = new EventTarget();

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  sky = new EventTarget();
  vi.stubGlobal('addEventListener', sky.addEventListener.bind(sky));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Fails so many times and then answers. */
const failing = (times: number) => {
  let asked = 0;
  return vi.fn(async (): Promise<string> => {
    asked += 1;
    if (asked <= times) throw new TypeError('Failed to fetch');
    return `answer ${asked}`;
  });
};

test('the pauses grow from less than a second to two minutes', () => {
  const pauses = [1, 2, 3, 4, 5, 9, 40].map(pauseAfter);
  expect(pauses[0]).toBeLessThan(1000);
  expect(pauses).toEqual(pauses.toSorted((a, b) => a - b));
  expect(pauses.at(-1)).toBe(120_000);
});

test('what does not arrive is asked for until it does', async () => {
  const ask = failing(4);
  const answer = untilThere(ask, new AbortController().signal);
  await vi.advanceTimersByTimeAsync(700);
  expect(ask).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(await answer).toBe('answer 5');
});

test('at once when the phone finds the network again', async () => {
  const ask = failing(4);
  const answer = untilThere(ask, new AbortController().signal);
  for (let i = 0; i < 4; i += 1) {
    await vi.advanceTimersByTimeAsync(1);
    sky.dispatchEvent(new Event('online'));
  }
  await vi.advanceTimersByTimeAsync(1);
  expect(await answer).toBe('answer 5');
});

test('and no longer once nobody needs it', async () => {
  const [ask, ended] = [failing(99), new AbortController()];
  const answer = untilThere(ask, ended.signal);
  await vi.advanceTimersByTimeAsync(5000);
  const asked = ask.mock.calls.length;
  ended.abort();
  expect(await answer).toBeNull();
  await vi.advanceTimersByTimeAsync(300_000);
  expect(ask).toHaveBeenCalledTimes(asked);
  expect(vi.getTimerCount()).toBe(0);
});
