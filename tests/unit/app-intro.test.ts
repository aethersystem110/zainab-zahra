import { expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import type { AppState } from '../../src/app/state.ts';
import type { Supply } from '../../src/app/tick.ts';
import { ALL_THERE, looks, NOTHING_COMES, TIME_STEPS, Visitor, WINDOWS } from './app.fixture.ts';

const SMOOTH = TIME_STEPS.filter((ms) => ms < 34);
const after = (now: number, seconds: number): boolean => now >= 1000 + seconds * 1000;
/** Her name comes after so many seconds, and the first painting after so many. */
const arriving = (name: number, painting: number) => (now: number): Supply => ({
  ...(after(now, painting) ? ALL_THERE : NOTHING_COMES), hasWords: after(now, name),
});

/** Seconds until the page is brushed over the first painting. */
const curtain = (v: Visitor): number => {
  const start = v.now;
  while (v.state.intro.brush === 0 && v.now - start < 30_000) v.frame();
  return (v.now - start) / 1000;
};

const rises = (every: number, name: number, painting: number): number =>
  curtain(new Visitor({ withIntro: true, every, supply: arriving(name, painting) }));

test('the curtain waits for her name and rises as soon as it is there', () => {
  for (const every of SMOOTH) {
    for (const seconds of [0, 0.3, 1, 2.5, 5]) {
      const when = rises(every, seconds, seconds);
      expect(when).toBeGreaterThanOrEqual(seconds);
      expect(when).toBeLessThan(Math.max(0.6, seconds) + 0.15);
    }
  }
});

test('for the painting it waits only a moment, because that can also come out of its own dabs', () => {
  for (const every of SMOOTH) {
    expect(rises(every, 0, 0.9)).toBeCloseTo(0.95, 0);
    expect(rises(every, 0, 0.9)).toBeGreaterThanOrEqual(0.9);
    for (const painting of [2, 9, 99]) expect(rises(every, 0.2, painting)).toBeLessThan(1.35);
    expect(rises(every, 3, 99)).toBeLessThan(3.15);
  }
});

test('letters that come later are written, and the painting fills them softly', () => {
  const v = new Visitor({ mode: 'about', supply: arriving(0.5, 1) });
  const largest = { written: 0, filled: 0 };
  let before = v.scene;
  for (let i = 0; i < 180; i += 1) {
    const { scene } = v.frame();
    largest.written = Math.max(largest.written, scene.written - before.written);
    largest.filled = Math.max(largest.filled, scene.from.filled - before.from.filled);
    before = scene;
    if (!after(v.now, 0.5)) expect([scene.written, scene.from.filled]).toEqual([0, 0]);
  }
  expect([v.scene.written, v.scene.from.filled]).toEqual([1, 1]);
  expect([largest.written < 0.06, largest.filled < 0.06]).toEqual([true, true]);
  expect(v.still).toBe(true);
});

test('letters that are there before the curtain rises have their full weight under it', () => {
  const v = new Visitor({ withIntro: true, supply: arriving(0.4, 0.4) });
  while (v.state.intro.brush === 0) v.frame();
  expect([v.scene.written, v.scene.from.filled]).toEqual([1, 1]);
});

test('it never waits longer than its patience when nothing arrives', () => {
  for (const every of SMOOTH) {
    expect(curtain(new Visitor({ withIntro: true, every, supply: () => NOTHING_COMES }))).toBeLessThan(6.2);
  }
});
test('it does not wait longer on a machine that draws slowly', () => {
  expect(curtain(new Visitor({ withIntro: true, every: 60, supply: () => NOTHING_COMES }))).toBeLessThan(6.5);
});

test('once begun it runs to its end without a step back and leaves an ordinary deck', () => {
  for (const window of WINDOWS) {
    const v = new Visitor({ withIntro: true, window });
    let { brush } = v.state.intro;
    while (v.state.intro.brush < 1) {
      expect(v.scene.field?.work).toBe(0);
      v.frame();
      expect(v.state.intro.brush).toBeGreaterThanOrEqual(brush);
      brush = v.state.intro.brush;
    }
    expect(v.settle()).toBeLessThan(4);
    expect(v.scene.field).toBeNull();
    expect(looks(v)).toEqual(looks(new Visitor({ window, mode: 'about' }).does(act.close).waits(4)));
  }
});

test('it is skipped when a work or the text about her was asked for', () => {
  for (const mode of ['work', 'about'] as const) {
    const v = new Visitor({ withIntro: true, mode, work: 3, supply: () => NOTHING_COMES });
    expect(v.scene.field).toBeNull();
    expect([v.state.open.x, v.state.turned.x]).toEqual(mode === 'work' ? [1, 0] : [0, 1]);
    expect(v.settle()).toBeLessThan(2);
  }
});

test('nobody has to watch it: opening a painting or the text, or turning the deck, cuts it short', () => {
  for (const change of [act.openFront, act.showAbout, (s: AppState) => act.step(s, 1, 1200)]) {
    const v = new Visitor({ withIntro: true, supply: () => NOTHING_COMES });
    v.frames(10).does(change).waits(0.55);
    expect(v.scene.field).toBeNull();
    expect(v.settle()).toBeLessThan(4);
  }
});

test('it is finished before a painting opens or its folio is turned over', () => {
  for (const change of [act.openFront, act.showAbout]) {
    const v = new Visitor({ withIntro: true }).frames(10).does(change);
    while (v.frame().state.intro.brush < 1) expect([v.state.open.x, v.state.turned.x]).toEqual([0, 0]);
    v.settle();
    expect(v.state.open.x + v.state.turned.x).toBe(1);
  }
});
