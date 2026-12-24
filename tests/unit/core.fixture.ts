import { readFileSync } from 'node:fs';
import type { Pose } from '../../src/core/compose.ts';
import { deckAt, deckIsStill, tickDeck, type Deck } from '../../src/core/deck.ts';
import { frameOf, placeWords, type Frame, type WordId, type WordSheet } from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { sequenceOf } from '../../src/core/sequence.ts';
import type { Script } from '../../src/core/types.ts';
import { FIT } from '../../src/core/zoom.ts';

/** Numbers from 0 to 1 that are the same in every run. */
export const seeded = (seed: number): (() => number) => {
  let state = (seed * 2654435761 + 1) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return ((state ^ (state >>> 15)) >>> 0) / 4294967296;
  };
};

export const between = (random: () => number, low: number, high: number): number => low + random() * (high - low);
export const wholeBetween = (random: () => number, low: number, high: number): number =>
  Math.floor(between(random, low, high + 1));

/** A time step between 1 and 60 milliseconds, in seconds. */
export const anyStep = (random: () => number): number => between(random, 0.001, 0.06);

const WIDTHS = [280, 320, 360, 390, 412, 480, 540, 600, 667, 768, 844, 932, 1024, 1180, 1280, 1366, 1440, 1920, 2560, 3440, 5120];
const HEIGHTS = [480, 530, 568, 640, 667, 720, 768, 844, 932, 1024, 1080, 1200, 1366, 1440, 1600, 2160];

export const FRAMES: readonly Frame[] = WIDTHS.flatMap((vw) => HEIGHTS.map((vh) => frameOf(vw, vh)));
export const STACKED = FRAMES.filter((f) => f.stacked);
export const WIDE = FRAMES.filter((f) => !f.stacked);
export const LAPTOP = frameOf(1440, 900);

/** Height divided by width, from a wide landscape to a hanging scroll. */
export const ASPECTS = [0.45, 0.7, 1, 1.25, 1.6, 2.3] as const;
export const SCRIPTS: readonly Script[] = ['latin', 'urdu'];

export const nameOf = (f: Frame): string => `${f.vw} x ${f.vh}`;
/** The windows, by name, for which something does not hold. */
export const failing = (frames: readonly Frame[], holds: (f: Frame) => boolean): readonly string[] =>
  frames.filter((f) => !holds(f)).map(nameOf);

export const windowOf = (f: Frame): Rect => ({ x: 0, y: 0, w: f.vw, h: f.vh });
export const liesIn = (r: Rect, room: Rect, slack = 0.001): boolean =>
  r.w > 0 && r.h > 0 &&
  r.x >= room.x - slack && r.y >= room.y - slack &&
  r.x + r.w <= room.x + room.w + slack && r.y + r.h <= room.y + room.h + slack;
export const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const SHEET: WordSheet = JSON.parse(
  readFileSync(new URL('../../assets/words.json', import.meta.url), 'utf8'),
) as WordSheet;

/** What is really written, without the empty rim of each word's cell. */
export const writtenWords = (script: Script, frame: Frame): readonly Rect[] =>
  placeWords(SHEET, script, frame).map(({ cell, rect }) => {
    const id = (Object.keys(SHEET.words) as WordId[]).find((k) => String(SHEET.words[k].cell) === String(cell))!;
    const [w, h] = [rect.w * SHEET.words[id].width, rect.h * SHEET.words[id].height];
    return { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h };
  });

export const upTo = (n: number): readonly number[] => Array.from({ length: n }, (_, i) => i);

export const poseWith = (change: Partial<Pose> = {}): Pose => ({
  frame: LAPTOP,
  deck: deckAt(0),
  sequence: sequenceOf(upTo(14)),
  aspects: Array.from({ length: 40 }, (_, i) => ASPECTS[i % ASPECTS.length]!),
  open: 0,
  turned: 0,
  squared: 0,
  intro: 1,
  view: FIT,
  life: 0,
  lifeRectOf: () => null,
  lifted: null,
  tilt: [0, 0],
  ...change,
});

/** Lets time pass without input until the deck is still, or for ten seconds. */
export const settle = (deck: Deck, now: number, step: () => number = () => 1 / 60): Deck => {
  let [d, t] = [deck, now];
  while (!deckIsStill(d) && t < now + 10_000) {
    const dt = step();
    t += dt * 1000;
    d = tickDeck(d, t, dt);
  }
  return d;
};

/** Every number anywhere inside a value. */
export const numbersIn = (value: unknown): readonly number[] => {
  if (typeof value === 'number') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(numbersIn);
};
export const allFinite = (value: unknown): boolean => numbersIn(value).every(Number.isFinite);
