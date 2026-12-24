import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { lifeRectOf } from '../../src/app/scene.ts';
import { frameOf } from '../../src/core/layout.ts';
import { between, looks, seeded, Visitor, WINDOWS } from './app.fixture.ts';

const opened = (window: readonly [number, number] = [1440, 900], work = 0): Visitor =>
  new Visitor({ mode: 'work', window, work });
const frontPicture = (v: Visitor) => v.folios.find((f) => f.depth === 0)!.picture;

/** The shown painting can be seen: it fills most of the window, or nearly all of it lies inside when it is small enough. */
const isInView = (v: Visitor): boolean => {
  const { x, y, w, h } = frontPicture(v);
  const { vw, vh } = v.state.frame;
  const shows = (at: number, size: number, room: number): boolean =>
    size <= room ? at >= -room / 4 && at + size <= (room * 5) / 4 : at < room / 4 && at + size > (room * 3) / 4;
  return shows(x, w, vw) && shows(y, h, vh);
};

describe('coming closer', () => {
  test('an enlarged painting never leaves the window, however it is zoomed and dragged', () => {
    for (const window of WINDOWS) {
      const random = seeded(window[0]);
      const v = opened(window);
      for (let i = 0; i < 30; i += 1) {
        v.does((s) => act.zoom(s, between(random, 1, 1.8), random() * window[0], random() * window[1]));
        v.does((s) => act.pan(s, between(random, -3000, 3000), between(random, -3000, 3000)));
        if (i % 6 === 5) v.does((s) => act.zoom(s, 0.3, 0, 0));
        v.settle();
        expect(isInView(v), `${window} round ${i}`).toBe(true);
        v.does(act.openFront);
      }
    }
  });

  test('zooming out again ends on the whole painting before anything closes', () => {
    const v = opened();
    const whole = looks(v);
    v.does((s) => act.zoom(s, 6, 200, 700)).settle();
    v.does((s) => act.zoom(s, 0.01, 900, 100)).settle();
    expect(v.state.mode).toBe('work');
    expect(looks(v)).toEqual(whole);
  });

  test('one level back shows the whole painting', () => {
    const v = opened();
    const whole = looks(v);
    v.does((s) => act.zoom(s, 3, 10, 10)).settle();
    expect(looks(v)).not.toEqual(whole);
    v.does(act.showWhole).settle();
    expect(looks(v)).toEqual(whole);
  });

  test('neither zoom nor pan does anything to a deck that is not opened', () => {
    const v = new Visitor();
    expect(act.zoom(v.state, 3, 0, 0)).toBe(v.state);
    expect(act.pan(v.state, 50, 50)).toBe(v.state);
    expect(act.canPan(v.state)).toBe(false);
  });

  test('the next painting comes whole and in its own colours', () => {
    const v = opened();
    v.does((s) => act.zoom(s, 4, 0, 0)).does((s) => act.isolate(s, '#a03020'));
    v.does((s) => act.paintPage(s, '#a03020')).waits(0.3);
    v.doesNow((s, now) => act.step(s, 1, now)).settle();
    const [seen, fresh] = [looks(v), looks(opened(undefined, 1))];
    const frontOf = (scene: typeof seen) => scene.folios.find((f) => f.pose.depth === 0);
    expect([seen.from, seen.to, frontOf(seen)]).toEqual([fresh.from, fresh.to, frontOf(fresh)]);
  });
});
test('an opened painting is large enough to be seen in a small window that is wider than tall', () => {
  for (const window of [[568, 320], [480, 480], [480, 320]] as const) {
    expect(frontPicture(opened(window)).w, String(window)).toBeGreaterThan(100);
  }
});

describe('real size', () => {
  test('is only there for works whose size is known', () => {
    const v = opened();
    for (let i = 0; i < 12; i += 1) {
      v.does((s) => act.setLifeSize(s, true)).settle();
      const { size } = act.workInFront(v.state);
      expect(v.state.lifeSize).toBe(Boolean(size));
      expect(v.state.life.x).toBe(size ? 1 : 0);
      if (size) expect(frontPicture(v).w).toBeCloseTo(size.width * v.state.pixelsPerMm, 6);
      v.doesNow((s, now) => act.step(s, 1, now)).settle();
      expect(v.state.lifeSize).toBe(Boolean(size && act.workInFront(v.state).size));
    }
  });

  test('every edge of a painting larger than the window can be reached, and it cannot be lost', () => {
    for (const window of WINDOWS) {
      const v = opened(window).does((s) => act.calibrate(s, 20)).does((s) => act.setLifeSize(s, true));
      v.settle();
      const { w, h } = frontPicture(v);
      const reach = (dx: number, dy: number) => {
        v.does((s) => act.pan(s, dx, dy)).settle();
        return frontPicture(v);
      };
      const first = reach(1e5, 1e5);
      const last = reach(-1e5, -1e5);
      if (w > window[0]) expect([first.x >= 0, last.x + w <= window[0]], `${window} sideways`).toEqual([true, true]);
      if (h > window[1]) expect([first.y >= 0, last.y + h <= window[1]], `${window} upright`).toEqual([true, true]);
      expect(act.canPan(v.state)).toBe(w > window[0] || h > window[1]);
    }
  });
  test('a painting that fits after the window grew lies where it should', () => {
    const v = opened([390, 844]).does((s) => act.setLifeSize(s, true)).does((s) => act.pan(s, 500, 500));
    v.does((s) => act.resize(s, frameOf(1440, 900))).settle();
    const fresh = opened().does((s) => act.setLifeSize(s, true));
    expect(act.canPan(v.state)).toBe(false);
    expect(lifeRectOf(v.state, 0)).toEqual(lifeRectOf(fresh.state, 0));
  });
  test('measuring the screen anew never loses the painting', () => {
    const v = opened().does((s) => act.calibrate(s, 20)).does((s) => act.setLifeSize(s, true));
    v.does((s) => act.pan(s, 5000, 5000)).does((s) => act.calibrate(s, 1.5)).settle();
    expect(isInView(v)).toBe(true);
  });
});

describe('colours from the painting', () => {
  test('one colour becomes the page and gives it back', () => {
    const v = opened();
    const own = looks(v);
    v.does((s) => act.paintPage(s, '#a03020')).settle();
    expect(v.scene.from.page.map((c) => Math.round(c * 255))).toEqual([0xa0, 0x30, 0x20]);
    v.does((s) => act.paintPage(s, null)).settle();
    expect(looks(v)).toEqual(own);
  });

  test('a painted page is gone once the painting lies on its folio again', () => {
    const v = new Visitor();
    const deck = looks(v);
    v.does(act.openFront).settle();
    v.does((s) => act.paintPage(s, '#a03020')).frames(12).does(act.close).settle();
    expect(v.state.tint).toBeNull();
    expect(looks(v)).toEqual(deck);
  });

  test('a colour can be isolated and let go', () => {
    const v = opened();
    const own = looks(v);
    v.does((s) => act.isolate(s, '#a03020')).settle();
    expect(v.scene.folios.find((f) => f.pose.depth === 0)!.only?.amount).toBe(1);
    v.does((s) => act.isolate(s, null)).settle();
    expect(looks(v)).toEqual(own);
  });
  test('the painting comes back when its colour becomes the page, although the mouse still rests on the dab', () => {
    const v = opened();
    v.does((s) => act.isolate(s, '#a03020')).settle();
    v.does((s) => act.paintPage(s, '#a03020')).settle();
    expect(v.scene.folios.find((f) => f.pose.depth === 0)!.only).toBeNull();
    expect(v.scene.from.page.map((c) => Math.round(c * 255))).toEqual([0xa0, 0x30, 0x20]);
  });
  test('the colour of the page is not looked for in the painting: nothing else would be left to see', () => {
    const v = opened().does((s) => act.paintPage(s, '#a03020'));
    v.does((s) => act.isolate(s, '#a03020')).settle();
    expect(v.scene.folios.find((f) => f.pose.depth === 0)!.only).toBeNull();
    v.does((s) => act.isolate(s, '#209030')).settle();
    expect(v.scene.folios.find((f) => f.pose.depth === 0)!.only?.amount).toBe(1);
  });
  test('a painted page does not pass to a work that is put in front by its address', () => {
    const v = new Visitor();
    v.does((s) => act.pickFilter(s, 'miniature')).settle();
    v.does(act.openFront).settle();
    v.does((s) => act.paintPage(s, '#a03020')).settle();
    v.does((s) => act.openFront(act.goToWork(s, 1))).settle();
    expect(v.front).toBe(1);
    expect(v.state.tint).toBeNull();
  });
});
