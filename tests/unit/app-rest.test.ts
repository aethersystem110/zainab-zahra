import { expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import type { Supply } from '../../src/app/tick.ts';
import { looks, NOTHING_COMES, pick, seeded, TIME_STEPS, Visitor, wander, WINDOWS } from './app.fixture.ts';

/** A few seconds, also on a machine that needs 60 ms for a frame. */
const SOON = 6;
const TURNING = ['step', 'scroll', 'bringForward', 'goToWork', 'grab', 'pull', 'letGo'];

const strayVisitor = (random: () => number): Visitor =>
  new Visitor({
    count: 2 + Math.floor(random() * 39),
    window: pick(random, WINDOWS),
    calm: random() < 0.25,
    every: pick(random, TIME_STEPS),
  });

const stops = (v: Visitor): number => v.doesNow((s, now) => act.letGo(s, 0, now)).settle(12);

test('the site comes to rest a few seconds after a patient visitor stops', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    for (let round = 0; round < 4; round += 1) {
      const deeds = Array.from({ length: 6 }, () => wander(v, random, TURNING));
      v.waits(1.5).doesNow((s, now) => act.step(s, random() < 0.5 ? 1 : -1, now));
      expect(stops(v), `seed ${seed} after ${deeds.join(', ')}`).toBeLessThan(SOON);
    }
  }
});
test('the site comes to rest a few seconds after a hasty visitor stops', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    for (let i = 0; i < 24; i += 1) wander(v, random);
    expect(stops(v), `seed ${seed}`).toBeLessThan(SOON);
  }
});
test('three folios on and one back ends on a page of one colour', () => {
  const v = new Visitor();
  for (let i = 0; i < 3; i += 1) v.doesNow((s, now) => act.step(s, 1, now));
  v.frames(3).doesNow((s, now) => act.step(s, -1, now));
  expect(v.settle()).toBeLessThan(SOON);
});
test('a painting opens even when it was clicked while the deck turned back', () => {
  const v = new Visitor();
  for (let i = 0; i < 3; i += 1) v.doesNow((s, now) => act.step(s, 1, now));
  v.frames(3).doesNow((s, now) => act.step(s, -1, now)).does(act.openFront).waits(SOON);
  expect(v.state.open.x).toBe(1);
});

test('once it is still, more frames show exactly the same picture', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    for (let i = 0; i < 8; i += 1) wander(v, random, TURNING);
    stops(v);
    const seen = looks(v);
    for (let i = 0; i < 30; i += 1) {
      expect(v.frame().still, `seed ${seed}, frame ${i}`).toBe(true);
      expect(looks(v), `seed ${seed}, frame ${i}`).toEqual(seen);
    }
  }
});

test('it is not called still while a finger holds the deck', () => {
  const v = new Visitor();
  v.doesNow(act.grab).waits(2);
  expect(v.still).toBe(false);
  expect(stops(v)).toBeLessThan(SOON);
});

test('it rests even when no picture ever arrives', () => {
  for (const mode of ['deck', 'work', 'about'] as const) {
    const v = new Visitor({ mode, supply: () => NOTHING_COMES });
    v.doesNow((s, now) => act.step(s, 1, now));
    expect(v.settle()).toBeLessThan(SOON);
    expect(v.scene.folios.every((f) => f.detail <= 1.4 && f.scan === 0)).toBe(true);
  }
});

test('pictures that arrive late are painted in until the front one is exact', () => {
  const late = (now: number): Supply => ({
    has: (work) => now > 3000 + work * 150,
    hasScan: () => now > 9000,
    hasLetters: () => true,
    hasWords: true,
  });
  for (const every of TIME_STEPS) {
    const v = new Visitor({ mode: 'work', supply: late, every });
    const front = () => v.scene.folios.find((f) => f.pose.depth === 0)!;
    expect(front().detail).toBeLessThanOrEqual(1.4);
    while (v.now < 7000) v.frame();
    v.settle();
    expect([front().detail, front().scan]).toEqual([5, 0]);
    while (v.now < 9000) v.frame();
    expect(v.settle()).toBeLessThan(SOON);
    expect([front().detail, front().scan]).toEqual([5, 1]);
  }
});

test('an exact painting is never painted over while it lies still in front', () => {
  const v = new Visitor();
  const detail = () => v.scene.folios.find((f) => f.pose.depth === 0)!.detail;
  for (let i = 0; i < 200; i += 1) {
    v.frame();
    expect(detail()).toBe(5);
  }
});
