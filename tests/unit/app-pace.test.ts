import { expect, test } from 'vitest';
import { introQuality, startPace, tickPace, type Pace } from '../../src/app/pace.ts';
import { between, seeded, WINDOWS } from './app.fixture.ts';

const run = (frames: number, ms: (i: number) => number, pace: Pace = startPace(1e6)): Pace =>
  Array.from({ length: frames }, (_, i) => ms(i)).reduce(tickPace, pace);

test('a machine that keeps up draws every pixel', () => {
  expect(run(2000, () => 16.7).quality).toBe(1);
  expect(run(2000, () => 8).quality).toBe(1);
});

test('a few slow frames now and then change nothing', () => {
  expect(run(2000, (i) => (i % 4 === 0 ? 60 : 16)).quality).toBe(1);
});

/** A machine whose time for a frame grows with the pixels it draws. */
const machine = (frames: number, full: number): Pace => {
  let pace = startPace(1e6);
  for (let i = 0; i < frames; i += 1) pace = tickPace(pace, full * pace.quality ** 2);
  return pace;
};

test('a slow machine gets fewer pixels within a few seconds, but never less than half', () => {
  expect(run(40, () => 40).quality).toBeLessThan(1);
  expect(machine(5000, 60).quality).toBe(0.5);
  expect(machine(5000, 110).quality).toBe(0.5);
  expect(machine(5000, 30).quality).toBe(0.8);
});

test('a display that shows only 30 pictures a second gets every pixel back, for good', () => {
  const pace = run(400, () => 33.3);
  expect(pace.quality).toBe(1);
  expect(run(4000, () => 33.3, pace).quality).toBe(1);
});

test('pauses do not count as slowness', () => {
  expect(run(500, () => 121).quality).toBe(1);
  expect(run(500, () => 1e6).quality).toBe(1);
});

test('the quality goes down one step at a time, and back to the full one only from the lowest', () => {
  const random = seeded(11);
  const steps = [1, 0.8, 0.64, 0.5];
  for (let round = 0; round < 40; round += 1) {
    let pace = startPace(1e6);
    for (let i = 0; i < 400; i += 1) {
      const next = tickPace(pace, between(random, 1, 60));
      const [was, is] = [steps.indexOf(pace.quality), steps.indexOf(next.quality)];
      expect(is === was || is === was + 1 || (was === 3 && is === 0 && next.capped)).toBe(true);
      pace = next;
    }
  }
});

test('every window starts with a sensible quality, and the opening is never finer than the whole', () => {
  for (const [w, h] of WINDOWS) {
    for (const ratio of [1, 1.5, 2, 3]) {
      const pixels = w * h * ratio ** 2;
      expect([0.8, 1]).toContain(startPace(pixels).quality);
      expect(introQuality(pixels)).toBeGreaterThanOrEqual(0.6);
      expect(introQuality(pixels)).toBeLessThanOrEqual(1);
    }
  }
});
