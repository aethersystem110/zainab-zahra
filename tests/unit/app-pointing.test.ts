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
      const { x, y, w, h } = v.state.frame.folio;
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
        expect(spot).toEqual({ on: 'behind', slot: depth });
        v.does((s) => act.bringForward(s, depth)).settle();
        expect([act.frontSlot(v.state), v.front]).toEqual([depth, depth]);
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

  test('lifts the folio it points at, and puts it down for another one', () => {
    const v = new Visitor();
    for (const slot of [2, 1, 3]) {
      v.does((s) => pointAt(s, { on: 'behind', slot }, 720, 200, 1, seeded(1))).settle();
      expect(v.state.lift).toEqual({ slot, amount: 1 });
    }
    v.does(pointAway).settle();
    expect(v.state.lift).toBeNull();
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
      expect([v.state.trail.strokes.length, v.state.lens.amount, v.state.lift, ...v.state.tilt]).toEqual([0, 0, null, 0, 0]);
    }
  });

  test('neither leans the folio nor paints for a visitor who asked for less motion', () => {
    const v = new Visitor({ calm: true });
    for (let i = 0; i < 10; i += 1) pointer(v, 30 + i * 40, 60).frame();
    expect([v.state.trail.strokes.length, ...v.state.tilt]).toEqual([0, 0, 0]);
  });
});
