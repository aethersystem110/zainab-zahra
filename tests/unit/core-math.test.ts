import { describe, expect, it } from 'vitest';
import {
  approach, clamp, damp, easeInOut, easeOut, inside, lerpRect, mod, settled, smoothstep, spring,
} from '../../src/core/math.ts';
import { anyStep, between, seeded, wholeBetween } from './core.fixture.ts';

describe('counting round', () => {
  it('gives a place from 0 to n - 1 for every whole number, also below zero', () => {
    for (let n = 1; n <= 40; n++) {
      for (let a = -90; a <= 90; a++) {
        const place = mod(a, n);
        expect(place >= 0 && place < n && Number.isInteger((a - place) / n)).toBe(true);
      }
    }
  });
});

describe('easing', () => {
  it.each([['easeOut', easeOut], ['easeInOut', easeInOut], ['smoothstep', (t: number) => smoothstep(0, 1, t)]])(
    '%s goes from 0 to 1, never back, and stays there',
    (_, ease) => {
      expect([ease(-3), ease(0), ease(1), ease(7)]).toEqual([0, 0, 1, 1]);
      let before = 0;
      for (let i = 0; i <= 500; i++) {
        const now = ease(i / 500);
        expect(now).toBeGreaterThanOrEqual(before);
        before = now;
      }
    },
  );
});

describe('moving towards a target', () => {
  it('approach never goes faster than its speed and arrives exactly', () => {
    const random = seeded(1);
    for (let run = 0; run < 50; run++) {
      const [to, speed] = [between(random, -5, 5), between(random, 0.5, 9)];
      let x = between(random, -5, 5);
      for (let i = 0; i < 20_000 && x !== to; i++) {
        const dt = anyStep(random);
        const next = approach(x, to, speed, dt);
        expect(Math.abs(next - x)).toBeLessThanOrEqual(speed * dt + 1e-9);
        x = next;
      }
      expect(x).toBe(to);
    }
  });

  it('damp and spring do not depend on the frame rate', () => {
    const slow = spring({ x: 0, v: 3 }, 2, 8.6, 0.06);
    let fast = { x: 0, v: 3 };
    let calm = 0;
    for (let i = 0; i < 60; i++) {
      fast = spring(fast, 2, 8.6, 0.001);
      calm = damp(calm, 2, 13, 0.001);
    }
    expect(fast.x).toBeCloseTo(slow.x, 9);
    expect(fast.v).toBeCloseTo(slow.v, 9);
    expect(calm).toBeCloseTo(damp(0, 2, 13, 0.06), 9);
  });

  it('a spring that starts at rest never swings past its target, and it settles', () => {
    const random = seeded(2);
    for (let run = 0; run < 100; run++) {
      const [target, stiffness] = [wholeBetween(random, -6, 6), between(random, 3, 30)];
      let s = { x: between(random, -6, 6), v: 0 };
      const side = Math.sign(target - s.x);
      for (let t = 0; t < 8; ) {
        const dt = anyStep(random);
        t += dt;
        s = spring(s, target, stiffness, dt);
        expect((target - s.x) * side).toBeGreaterThanOrEqual(-1e-9);
      }
      expect(settled(s, target)).toBe(true);
    }
  });
});

describe('rectangles', () => {
  it('lerpRect starts at the first, ends at the second, and inside counts the edges', () => {
    const [a, b] = [{ x: 0, y: 1, w: 10, h: 20 }, { x: 5, y: -4, w: 30, h: 2 }];
    expect(lerpRect(a, b, 0)).toEqual(a);
    expect(lerpRect(a, b, 1)).toEqual(b);
    expect([inside(a, 0, 1), inside(a, 10, 21), inside(a, 10.1, 5), inside(a, 5, 0.9)]).toEqual([true, true, false, false]);
  });

  it('clamp holds a number between its limits', () => {
    expect([clamp(-1, 0, 2), clamp(1, 0, 2), clamp(9, 0, 2)]).toEqual([0, 1, 2]);
  });
});
