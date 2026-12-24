import { describe, expect, it } from 'vitest';
import { dryOut, EMPTY_TRAIL, lift, STROKE_LIFE, strokeTo, trailData, type Trail } from '../../src/render/trail.ts';
import { TRAIL } from '../../src/render/shaders/strokes.ts';
import { allFinite, anyStep, between, seeded } from './core.fixture.ts';

const wander = (seed: number, steps: number): { readonly trail: Trail; readonly now: number } => {
  const random = seeded(seed);
  let [trail, now, x, y] = [EMPTY_TRAIL, 0, 400, 300];
  for (let i = 0; i < steps; i++) {
    now += anyStep(random);
    x += between(random, -160, 160);
    y += between(random, -160, 160);
    trail = random() < 0.05 ? lift(trail) : strokeTo(trail, x, y, now, random);
    trail = dryOut(trail, now);
  }
  return { trail, now };
};

describe('the strokes a pointer leaves', () => {
  it('never become more than the page can draw, and all have a shape', () => {
    for (let seed = 0; seed < 40; seed++) {
      const { trail } = wander(seed, 200);
      expect(trail.strokes.length).toBeLessThanOrEqual(TRAIL);
      expect(allFinite(trail)).toBe(true);
      expect(trail.strokes.every((s) => s.length > 0 && s.width > 0 && s.tone >= 0 && s.tone < 1)).toBe(true);
    }
  });

  it('are all dry soon after the pointer stops, so that nothing is drawn any more', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { trail, now } = wander(seed, 200);
      expect(trail.strokes.length).toBeGreaterThan(0);
      expect(dryOut(trail, now + STROKE_LIFE + 0.001).strokes).toEqual([]);
    }
  });

  it('need a clear movement: a trembling hand leaves none', () => {
    const random = seeded(60);
    let trail = strokeTo(EMPTY_TRAIL, 200, 200, 0, random);
    for (let i = 0; i < 500; i++) trail = strokeTo(trail, 200 + between(random, -20, 20), 200 + between(random, -20, 20), i / 60, random);
    expect(trail.strokes).toEqual([]);
  });

  it('do not jump across the page to the place where the pointer comes back', () => {
    const random = seeded(61);
    const before = strokeTo(strokeTo(EMPTY_TRAIL, 0, 0, 0, random), 60, 0, 0.1, random);
    const back = strokeTo(lift(before), 1400, 800, 0.2, random);
    expect(back.strokes).toEqual(before.strokes);
  });

  it('run along the way of the pointer', () => {
    const random = seeded(62);
    for (let turn = 0; turn < 60; turn++) {
      const angle = between(random, -3, 3);
      const start = strokeTo(EMPTY_TRAIL, 500, 500, 0, random);
      const { strokes } = strokeTo(start, 500 + 90 * Math.cos(angle), 500 + 90 * Math.sin(angle), 0.1, random);
      expect(Math.abs(strokes[0]!.angle - angle)).toBeLessThan(0.13);
    }
  });

  it('are handed over in full, and the unused places are empty', () => {
    const { trail } = wander(7, 30);
    const data = trailData(trail);
    expect(data).toHaveLength(TRAIL * 8);
    trail.strokes.forEach((s, i) => expect(data[i * 8 + 5]).toBeCloseTo(s.born, 4));
    expect(data.slice(trail.strokes.length * 8).every((v) => v === 0)).toBe(true);
  });
});
