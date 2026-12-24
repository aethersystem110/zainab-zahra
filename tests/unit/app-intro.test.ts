import { expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import type { AppState } from '../../src/app/state.ts';
import { ALL_THERE, looks, NOTHING_COMES, TIME_STEPS, Visitor, WINDOWS } from './app.fixture.ts';

const SMOOTH = TIME_STEPS.filter((ms) => ms < 34);
const readyAfter = (seconds: number) => (now: number) => (now >= 1000 + seconds * 1000 ? ALL_THERE : NOTHING_COMES);

/** Seconds until the page is brushed over the first painting. */
const curtain = (v: Visitor): number => {
  const start = v.now;
  while (v.state.intro.brush === 0 && v.now - start < 30_000) v.frame();
  return (v.now - start) / 1000;
};

test('the curtain waits for the first painting and rises as soon as it is there', () => {
  for (const every of SMOOTH) {
    for (const seconds of [0, 0.3, 1, 2.5, 5]) {
      const rises = curtain(new Visitor({ withIntro: true, every, supply: readyAfter(seconds) }));
      expect(rises).toBeGreaterThanOrEqual(seconds);
      expect(rises).toBeLessThan(Math.max(0.6, seconds) + 0.15);
    }
  }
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
