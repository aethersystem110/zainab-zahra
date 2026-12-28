import { frameOf } from '../../src/core/layout.ts';
import type { FolioDraw } from '../../src/core/compose.ts';
import type { Kind, Work } from '../../src/core/types.ts';
import * as act from '../../src/app/actions.ts';
import { handDown, handMoves, handRests, handUp, NO_HAND, type Hand, type Moment } from '../../src/app/hand.ts';
import { pointAt, pointAway, spotAt } from '../../src/app/pointing.ts';
import { foliosOf, sceneOf } from '../../src/app/scene.ts';
import { startState, type AppState, type Mode } from '../../src/app/state.ts';
import { isStill, tick, type Supply } from '../../src/app/tick.ts';
import { NOT_WHEELING, wheeled, wheelOn, type WheelStep, type Wheeling } from '../../src/app/wheeling.ts';
import type { SceneDraw } from '../../src/render/scene.ts';

export type Change = (state: AppState) => AppState;

/** Numbers from 0 to 1 that are the same in every run (mulberry32). */
export const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const between = (random: () => number, low: number, high: number): number => low + random() * (high - low);
export const pick = <T>(random: () => number, from: readonly T[]): T => from[Math.floor(random() * from.length)]!;

export const WINDOWS: readonly (readonly [number, number])[] = [
  [280, 480], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900], [1920, 1080], [3440, 1440], [5120, 2160],
];
export const TIME_STEPS = [1, 8, 16.7, 33, 60] as const;
export const FILTERS = ['all', 'miniature', 'abstract'] as const;

const hexOf = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Every third work is an abstract, every fourth has no known size, and all have their own colours. */
const madeUpWork = (i: number, kind: Kind): Work => ({
  slug: `work-${i}`,
  title: `Work ${i}`,
  kind,
  date: '1830',
  ...(i % 4 === 3 ? {} : { size: { width: 120 + 37 * (i % 7), height: 160 + 23 * (i % 5) } }),
  colours: { page: hexOf(0x204060 + i * 0x030507), paint: hexOf(0x806040 + i * 0x020304), name: '#e0a04a', ink: '#f3e2c2' },
  pigments: [{ name: 'Red', hex: '#a03020' }],
  aspect: [1.4, 0.7, 1, 2.1, 0.45][i % 5]!,
  files: { card: `${i}/card`, small: `${i}/small`, letters: `${i}/letters`, full: `${i}/full`, og: `${i}/og` },
  cardPixels: [1200, 1000],
  smallPixels: [900, 750],
  fullPixels: [3400, 2800],
  letters: { zoom: 6, left: { u: 0.5, v: 0.5, w: 0.2, h: 0.15 }, right: { u: 0.5, v: 0.5, w: 0.2, h: 0.15 } },
  seed: 'AAAA',
});

export const worksOf = (count: number, kindOf = (i: number): Kind => (i % 3 === 1 ? 'abstract' : 'miniature')) =>
  Array.from({ length: count }, (_, i) => madeUpWork(i, kindOf(i)));

/** All pictures are there from the start. */
export const ALL_THERE: Supply = { has: () => true, hasScan: () => true, hasLetters: () => true, hasWords: true };
export const NOTHING_COMES: Supply = { has: () => false, hasScan: () => false, hasLetters: () => false, hasWords: false };

export interface Visit {
  readonly count?: number;
  readonly works?: readonly Work[];
  readonly window?: readonly [number, number];
  readonly calm?: boolean;
  readonly mode?: Mode;
  readonly work?: number;
  /** Milliseconds between two frames. */
  readonly every?: number;
  /** Which pictures are there after so many milliseconds. */
  readonly supply?: (now: number) => Supply;
  /** Leaves the opening scene to be played. */
  readonly withIntro?: boolean;
}

/** Plays the part of machine.ts without a browser: one state, a clock, ticks, and actions in between. */
export class Visitor {
  state: AppState;
  before: AppState;
  now = 1000;
  every: number;
  wheeling: Wheeling = NOT_WHEELING;
  hand: Hand = NO_HAND;
  /** Looks at every frame, also at those in the middle of a gesture. */
  onFrame: () => void = () => undefined;
  readonly supply: (now: number) => Supply;

  constructor(visit: Visit = {}) {
    const { count = 12, window = [1440, 900], calm = false, mode = 'deck', work = 0, every = 16.7 } = visit;
    const works = visit.works ?? worksOf(count);
    const start = startState({ works, frame: frameOf(...window), calm, mode, work, pixelsPerMm: 4.25 });
    this.state = { ...start, aboutHeight: 560 };
    this.before = this.state;
    this.every = every;
    this.supply = visit.supply ?? (() => ALL_THERE);
    if (!visit.withIntro) this.settle(20);
  }

  does(change: Change): this {
    this.state = change(this.state);
    return this;
  }

  /** The same, for actions that need the time in milliseconds. */
  doesNow(change: (state: AppState, now: number) => AppState): this {
    this.state = change(this.state, this.now);
    return this;
  }

  /** One step of a trackpad over the middle of the window, or whatever else a wheel can say. */
  scrolls(deltaY: number, more: Partial<WheelStep> = {}): this {
    const { vw, vh } = this.state.frame;
    const event = { deltaX: 0, deltaY, deltaMode: 0, ctrlKey: false, clientX: vw / 2, clientY: vh / 2, ...more };
    this.wheeling = wheelOn(this.wheeling, event, this.state, this.now);
    return this.doesNow((s, now) => wheeled(s, this.wheeling, event, now));
  }

  /** One click of a mouse wheel. */
  clicks(folios: number): this {
    return this.scrolls(120 * folios, { wheelDeltaY: -120 * folios });
  }

  private take([hand, state]: Moment): this {
    [this.hand, this.state] = [hand, state];
    return this;
  }

  /** A finger comes down on the page. */
  down(x: number, y: number, id = 1): this {
    return this.take(handDown(this.hand, this.state, { id, x, y }, this.now));
  }

  movesTo(x: number, y: number, id = 1): this {
    return this.take(handMoves(this.hand, this.state, { id, x, y }, spotAt(this.state, this.folios, x, y), this.now));
  }

  /** It is lifted, or taken away by the browser. */
  up(id = 1, given = true): this {
    const at = this.hand.contacts.find((c) => c.id === id);
    return at ? this.take(handUp(this.hand, this.state, at, spotAt(this.state, this.folios, at.x, at.y), this.now, given)) : this;
  }

  taps(x: number, y: number): this {
    return this.down(x, y).up();
  }

  /** It does not move for long enough. */
  rests(): this {
    const at = this.hand.contacts[0]!;
    this.waits(0.3);
    return this.take(handRests(this.hand, this.state, spotAt(this.state, this.folios, at.x, at.y)));
  }

  /** Moves some fingers in straight lines at the same time, a little with every frame. */
  drags(ways: Readonly<Record<number, readonly [number, number]>>, frames = 12): this {
    const from = this.hand.contacts;
    for (let i = 1; i <= frames; i += 1) {
      this.frame();
      for (const { id, x, y } of from) {
        const [dx, dy] = ways[id] ?? [0, 0];
        if (ways[id]) this.movesTo(x + (dx * i) / frames, y + (dy * i) / frames, id);
      }
    }
    return this;
  }

  frame(ms = this.every): this {
    this.now += ms;
    this.before = this.state;
    this.state = tick(this.state, this.supply(this.now), this.now, ms / 1000);
    this.onFrame();
    return this;
  }

  frames(count: number): this {
    for (let i = 0; i < count; i += 1) this.frame();
    return this;
  }

  waits(seconds: number): this {
    return this.frames(Math.ceil((seconds * 1000) / this.every));
  }

  get still(): boolean {
    return isStill(this.state, this.before);
  }

  /** Runs until nothing moves. Returns the seconds it took, or Infinity when it never came to rest. */
  settle(patience = 10): number {
    const start = this.now;
    do {
      this.frame();
      if (this.still) return (this.now - start) / 1000;
    } while (this.now - start < patience * 1000);
    return Infinity;
  }

  get front(): number {
    return act.frontWork(this.state);
  }

  get folios(): readonly FolioDraw[] {
    return foliosOf(this.state);
  }

  get scene(): SceneDraw {
    return sceneOf(this.state, this.folios, this.now / 1000);
  }
}

/** What is on the screen, without the clock, to compare two moments. JSON makes no difference between 0 and -0. */
export const looks = (v: Visitor): SceneDraw => JSON.parse(JSON.stringify({ ...v.scene, now: 0 })) as SceneDraw;

/** The path of the first number that is not finite, or null. */
export const badNumber = (value: unknown, path = ''): string | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} = ${value}`;
  if (value instanceof Map) return badNumber([...value], path);
  if (typeof value !== 'object' || value === null) return null;
  for (const [key, inner] of Object.entries(value)) {
    const found = badNumber(inner, `${path}.${key}`);
    if (found) return found;
  }
  return null;
};

type Deed = (v: Visitor, random: () => number) => void;

const anywhere = (v: Visitor, random: () => number): readonly [number, number] => [
  random() * v.state.frame.vw, random() * v.state.frame.vh,
];

const HEXES = ['#a03020', '#1a2b3c', '#f0e0c0'] as const;

/** One or two fingers do something, slowly or fast, and are lifted or taken away. */
const touch: Deed = (v, r) => {
  const two = r() < 0.4;
  const way = (): readonly [number, number] => [between(r, -300, 300), between(r, -300, 300)];
  v.down(...anywhere(v, r));
  if (two) v.down(...anywhere(v, r), 2);
  if (!two && r() < 0.2) v.rests();
  if (r() < 0.8) v.drags(two ? { 1: way(), 2: way() } : { 1: way() }, 1 + Math.floor(r() * 12));
  if (r() < 0.2) v.waits(0.2);
  v.up(two && r() < 0.5 ? 2 : 1, r() < 0.9);
  if (two && r() < 0.5) v.drags({ 1: way(), 2: way() }, 4);
  v.up(1).up(2);
};

/** Everything a visitor can do. The palette and life size are only on the screen beside an opened painting. */
export const DEEDS: Readonly<Record<string, Deed>> = {
  step: (v, r) => v.doesNow((s, now) => act.step(s, r() < 0.5 ? 1 : -1, now)),
  scroll: (v, r) => v.scrolls(between(r, -400, 400)),
  push: (v, r) => v.scrolls(between(r, -60, 60)),
  grab: (v) => v.doesNow(act.grab),
  pull: (v, r) => v.doesNow((s, now) => act.pull(s, s.deck.target + between(r, -0.6, 0.6), now)),
  letGo: (v, r) => v.doesNow((s, now) => act.letGo(s, between(r, -20, 20), now)),
  bringForward: (v, r) => v.does((s) => act.bringForward(s, act.frontSlot(s) + 1 + Math.floor(r() * 5))),
  openFront: (v) => v.does(act.openFront),
  close: (v) => v.does(act.close),
  showAbout: (v) => v.does(act.showAbout),
  goToWork: (v, r) => v.does((s) => act.goToWork(s, Math.floor(r() * s.works.length))),
  pickFilter: (v, r) => v.does((s) => act.pickFilter(s, pick(r, FILTERS))),
  zoom: (v, r) => v.does((s) => act.zoom(s, Math.exp(between(r, -0.8, 1.2)), ...anywhere(v, r))),
  pan: (v, r) => v.does((s) => act.pan(s, between(r, -900, 900), between(r, -900, 900))),
  touch,
  showWhole: (v) => v.does(act.showWhole),
  isolate: (v, r) => v.does((s) => (s.mode === 'work' ? act.isolate(s, pick(r, [null, ...HEXES])) : s)),
  paintPage: (v, r) => v.does((s) => (s.mode === 'work' ? act.paintPage(s, pick(r, [null, ...HEXES])) : s)),
  setLifeSize: (v, r) => v.does((s) => (s.mode === 'work' ? act.setLifeSize(s, r() < 0.7) : s)),
  calibrate: (v, r) => v.does((s) => act.calibrate(s, between(r, 1.5, 20))),
  resize: (v, r) => v.does((s) => act.resize(s, frameOf(...pick(r, WINDOWS)))),
  pointAt: (v, r) => {
    const [x, y] = anywhere(v, r);
    v.does((s) => pointAt(s, spotAt(s, foliosOf(s), x, y), x, y, v.now / 1000, r));
  },
  pointAway: (v) => v.does(pointAway),
};

/** One random deed, then a few frames. Returns the name of the deed. */
export const wander = (v: Visitor, random: () => number, leaveOut: readonly string[] = []): string => {
  const name = pick(random, Object.keys(DEEDS).filter((deed) => !leaveOut.includes(deed)));
  DEEDS[name]!(v, random);
  v.frames(Math.floor(random() ** 2 * 14));
  return name;
};
