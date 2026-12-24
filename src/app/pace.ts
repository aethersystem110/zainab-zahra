/** Watches how fast frames come and draws fewer pixels in motion when a machine cannot keep up. */
export interface Pace {
  readonly quality: number;
  /** Of the frames in the current window: how many there were, how many were slow, and their time together. */
  readonly seen: number;
  readonly slow: number;
  readonly sum: number;
  /** Mean time of a frame before any pixels were saved, in milliseconds. */
  readonly before: number | null;
  /** Fewer pixels did not help, so it is the display that is slow (a phone saving power), and it gets them all. */
  readonly capped: boolean;
}

const STEPS = [1, 0.8, 0.64, 0.5] as const;
/** Slower than 45 pictures a second. */
const SLOW_MS = 22;
const WINDOW = 36;
const NOTHING_SEEN = { seen: 0, slow: 0, sum: 0 } as const;

/** The opening paints the whole window with dabs, twice, so large windows get it a little softer. */
export const introQuality = (pixels: number): number => Math.min(1, Math.max(0.6, Math.sqrt(3.2e6 / pixels)));

export const startPace = (pixels: number): Pace => ({
  ...NOTHING_SEEN, quality: pixels > 6.2e6 ? 0.8 : 1, before: null, capped: false,
});

const judge = (pace: Pace): Pace => {
  const next: Pace = { ...pace, ...NOTHING_SEEN };
  if (pace.capped || pace.slow <= WINDOW * 0.55) return next;
  const mean = pace.sum / pace.seen;
  const lower = STEPS.find((q) => q < pace.quality);
  if (lower !== undefined) return { ...next, quality: lower, before: pace.before ?? mean };
  return pace.before !== null && mean > pace.before * 0.85 ? { ...next, quality: 1, capped: true } : next;
};

export const tickPace = (pace: Pace, ms: number): Pace => {
  // a pause this long is a tab in the background or a picture being unpacked, not a slow machine,
  // and no time at all is the same moment drawn again
  if (ms > 120 || ms <= 0) return pace;
  const now = { ...pace, seen: pace.seen + 1, slow: pace.slow + (ms > SLOW_MS ? 1 : 0), sum: pace.sum + ms };
  return now.seen < WINDOW ? now : judge(now);
};
