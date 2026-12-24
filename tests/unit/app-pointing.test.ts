import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { pointAt, pointAway, spotAt } from '../../src/app/pointing.ts';
import { looks, seeded, Visitor, WINDOWS } from './app.fixture.ts';

const pointer = (v: Visitor, x: number, y: number, random = seeded(1)): Visitor =>
  v.does((s) => pointAt(s, spotAt(s, v.folios, x, y), x, y, v.now / 1000, random));

describe('what lies under the pointer', () => {
  test('the middle of the front painting is the middle of the front painting', () => {
    for (const window of WINDOWS) {
      const v = new Visitor({ window });
      const { x, y, w, h } = v.folios.find((f) => f.depth === 0)!.picture;
      const spot = spotAt(v.state, v.folios, x + w / 2, y + h / 2);
      expect(spot.on).toBe('front');
      if (spot.on === 'front') expect([spot.u, spot.v].map((n) => n.toFixed(6))).toEqual(['0.500000', '0.500000']);
    }
  });

  test('the strip of a folio behind names that folio, and a click brings it to the front', () => {
    for (const window of WINDOWS) {
      for (const depth of [1, 2, 3]) {
        const v = new Visitor({ window });
        const [folio, nearer] = [depth, depth - 1].map((slot) => v.folios.find((f) => f.slot === slot)!.paper);
        const spot = spotAt(v.state, v.folios, window[0] / 2, (folio!.y + nearer!.y) / 2);
        expect(spot).toEqual({ on: 'other', slot: depth });
        v.does((s) => act.bringForward(s, depth)).settle();
        expect([act.frontSlot(v.state), v.front]).toEqual([depth, depth]);
      }
    }
  });

  test('the folio that was passed lies at the lower edge, and a click brings it back', () => {
    for (const window of WINDOWS) {
      const v = new Visitor({ window, work: 4 });
      const passed = v.folios.find((f) => f.slot === 3)!;
      const [x, bottom] = [window[0] / 2, window[1] - 2];
      if (passed.paper.y > bottom) continue;
      // on its margin, and on its picture where that shows
      for (const y of [passed.paper.y + 1, bottom]) {
        expect(spotAt(v.state, v.folios, x, y)).toEqual({ on: 'other', slot: 3 });
      }
      v.does((s) => act.bringForward(s, 3)).settle();
      expect(v.front).toBe(3);
    }
  });

  test('a folio that has come up does not cover the strip of the next one', () => {
    for (const window of WINDOWS) {
      const v = new Visitor({ window });
      const strips = [1, 2, 3].map((slot) => {
        const [folio, nearer] = [slot, slot - 1].map((s) => v.folios.find((f) => f.slot === s)!.paper);
        return { slot, x: window[0] / 2, top: folio!.y, bottom: nearer!.y };
      });
      for (const { slot, x, top, bottom } of strips) {
        for (const share of [0.9, 0.5, 0.1]) {
          pointer(v, x, top + (bottom - top) * share).settle();
          expect([...v.state.lifts.keys()]).toEqual([slot]);
        }
      }
    }
  });

  test('a spot on the painting is always a share from 0 to 1, also while the deck moves', () => {
    const random = seeded(7);
    for (const window of WINDOWS) {
      const v = new Visitor({ window });
      for (let i = 0; i < 150; i += 1) {
        if (i % 40 === 0) v.doesNow((s, now) => act.step(s, 1, now));
        v.frame();
        const spot = spotAt(v.state, v.folios, random() * window[0], random() * window[1]);
        if (spot.on !== 'front') continue;
        expect(Math.min(spot.u, spot.v)).toBeGreaterThanOrEqual(0);
        expect(Math.max(spot.u, spot.v)).toBeLessThanOrEqual(1);
      }
    }
  });

  test('the corner of the window is the page', () => {
    const v = new Visitor();
    expect(spotAt(v.state, v.folios, 2, 2)).toEqual({ on: 'page' });
  });
});

describe('a mouse over the deck', () => {
  test('makes her name the magnifying glass over the painting, and only there', () => {
    const v = pointer(new Visitor(), 720, 520);
    v.settle();
    expect(v.scene.lens.amount).toBe(1);
    pointer(v, 5, 5).settle();
    expect(v.scene.lens.amount).toBe(0);
  });

  const pointsBehind = (v: Visitor, slot: number): Visitor =>
    v.does((s) => pointAt(s, { on: 'other', slot }, 720, 200, 1, seeded(1)));

  test('lifts the folio it points at, and only that one', () => {
    const v = new Visitor();
    for (const slot of [2, 1, 3]) {
      pointsBehind(v, slot).settle();
      expect([...v.state.lifts]).toEqual([[slot, 1]]);
    }
    v.does(pointAway).settle();
    expect(v.state.lifts.size).toBe(0);
  });

  test('lifts the next folio at once, while the last one is still going down', () => {
    const v = new Visitor();
    pointsBehind(v, 3).settle();
    const before = v.folios.find((f) => f.slot === 2)!.paper.y;
    pointsBehind(v, 2).frames(2);
    expect(v.state.lifts.get(2)).toBeGreaterThan(0.3);
    expect(v.state.lifts.get(3)).toBeGreaterThan(0.3);
    expect(v.folios.find((f) => f.slot === 2)!.paper.y).toBeLessThan(before - 5);
  });

  test('runs through the pile like a wave: the longer ago, the lower', () => {
    const v = new Visitor();
    for (const slot of [1, 2, 3, 4]) pointsBehind(v, slot).frames(4);
    v.does(pointAway).frame();
    const heights = [1, 2, 3, 4].map((slot) => v.state.lifts.get(slot)!);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(heights[0]).toBeGreaterThan(0);
    expect(v.settle()).toBeLessThan(2);
  });

  test('leaves strokes on the page that dry away', () => {
    const v = new Visitor();
    for (let i = 0; i < 12; i += 1) pointer(v, 20 + i * 15, 40).frame();
    expect(v.scene.trail?.strokes.length).toBeGreaterThan(1);
    expect(v.scene.to?.work).toBe(1);
    expect(v.settle()).toBeLessThan(3);
    expect(v.scene.trail?.strokes).toEqual([]);
    expect(v.scene.to).toBeNull();
  });

  test('leaves nothing behind once it is gone', () => {
    const v = new Visitor();
    const alone = looks(v);
    const random = seeded(3);
    for (let i = 0; i < 60; i += 1) pointer(v, random() * 1440, random() * 900, random).frame();
    v.does(pointAway).settle();
    const after = looks(v);
    expect({ ...after, lens: alone.lens, trail: alone.trail }).toEqual(alone);
    expect(after.lens.amount).toBe(0);
  });

  test('does nothing to an opened painting, the text about her or the opening scene', () => {
    for (const visit of [{ mode: 'work' }, { mode: 'about' }, { withIntro: true }] as const) {
      const v = new Visitor(visit);
      for (let i = 0; i < 10; i += 1) pointer(v, 30 + i * 40, 60).frame();
      expect([v.state.trail.strokes.length, v.state.lens.amount, v.state.lifts.size, ...v.state.tilt]).toEqual([0, 0, 0, 0, 0]);
    }
  });

  test('neither leans the folio nor paints for a visitor who asked for less motion', () => {
    const v = new Visitor({ calm: true });
    for (let i = 0; i < 10; i += 1) pointer(v, 30 + i * 40, 60).frame();
    expect([v.state.trail.strokes.length, ...v.state.tilt]).toEqual([0, 0, 0]);
  });
});
