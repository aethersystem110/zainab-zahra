import { describe, expect, it } from 'vitest';
import { frameOf, openedPicture } from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { carriedOver, FIT, followView, maxZoom, panBy, zoomAt, zoomedRect, type Bounds, type View } from '../../src/core/zoom.ts';
import { allFinite, anyStep, ASPECTS, between, pieceOf, seeded } from './core.fixture.ts';

const SIZES = [[280, 640], [390, 844], [844, 390], [1024, 768], [1024, 1366], [1440, 900], [2560, 1080], [5120, 2160]] as const;
const BOUNDS: readonly Bounds[] = SIZES.flatMap(([vw, vh]) =>
  ASPECTS.map((aspect) => {
    const rect = openedPicture(pieceOf(aspect), frameOf(vw, vh));
    return { rect, vw, vh, max: maxZoom(3400, rect.w) };
  }),
);

/** Along one direction: a small picture lies in the window, a large one covers it, but for a quarter of the window. */
const isKept = (start: number, size: number, room: number): boolean => {
  const air = room / 4;
  return size <= room ? start >= -air && start + size <= room + air : start <= air && start + size >= room - air;
};
/** It can go no further that way: another push does not move it. */
const atEdge = (view: View, bounds: Bounds, way: 'x' | 'y'): boolean =>
  [-9, 9].some((by) => panBy(view, way === 'x' ? by : 0, way === 'y' ? by : 0, bounds)[way] === view[way]);

const play = (bounds: Bounds, seed: number, seen: (before: View, after: View, x: number, y: number, factor: number) => void): View => {
  const random = seeded(seed);
  let view = FIT;
  for (let i = 0; i < 150; i++) {
    const [x, y] = [random() * bounds.vw, random() * bounds.vh];
    const factor = random() < 0.6 ? between(random, 1, 1.6) : between(random, 0.6, 1);
    const pan = random() < 0.3;
    const next = pan
      ? panBy(view, between(random, -900, 900), between(random, -900, 900), bounds)
      : zoomAt(view, factor, x, y, bounds);
    seen(view, next, x, y, pan ? 1 : factor);
    view = next;
  }
  return view;
};

describe('coming closer', () => {
  it('never loses the picture, however it is zoomed and moved', () => {
    BOUNDS.forEach((bounds, seed) => {
      play(bounds, seed, (_, after) => {
        const r = zoomedRect(bounds.rect, after);
        expect(allFinite(after)).toBe(true);
        expect(after.zoom >= 1 && after.zoom <= bounds.max + 1e-9).toBe(true);
        expect(isKept(r.x, r.w, bounds.vw) && isKept(r.y, r.h, bounds.vh)).toBe(true);
      });
    });
  });

  it('keeps the spot under the pointer in place, unless the edge of the picture is in the way', () => {
    BOUNDS.forEach((bounds, seed) => {
      let exact = 0;
      play(bounds, 100 + seed, (before, after, x, y, factor) => {
        if (factor <= 1 || after.zoom <= before.zoom) return;
        const [a, b] = [zoomedRect(bounds.rect, before), zoomedRect(bounds.rect, after)];
        const slipX = Math.abs(b.x + ((x - a.x) / a.w) * b.w - x);
        const slipY = Math.abs(b.y + ((y - a.y) / a.h) * b.h - y);
        expect(slipX < 0.001 || atEdge(after, bounds, 'x')).toBe(true);
        expect(slipY < 0.001 || atEdge(after, bounds, 'y')).toBe(true);
        exact += slipX < 0.001 && slipY < 0.001 ? 1 : 0;
      });
      expect(exact).toBeGreaterThan(5);
    });
  });

  it('holds the middle of the picture still from the first step to the last, wherever the picture lies', () => {
    for (const bounds of BOUNDS) {
      const middle = [bounds.rect.x + bounds.rect.w / 2, bounds.rect.y + bounds.rect.h / 2] as const;
      let view = FIT;
      for (let i = 0; i < 40; i++) view = zoomAt(view, 1.05, ...middle, bounds);
      expect([view.x, view.y]).toEqual([expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    }
  });

  it('goes at least three times closer on every window, and not beyond 24 times', () => {
    for (const { max } of BOUNDS) expect(max >= 3 && max <= 24).toBe(true);
    expect([maxZoom(1200, 5000), maxZoom(9000, 100)]).toEqual([3, 24]);
  });
});

describe('going back', () => {
  it('ends at the whole picture in its place', () => {
    BOUNDS.forEach((bounds, seed) => {
      let view = play(bounds, 200 + seed, () => {});
      for (let i = 0; i < 40; i++) view = zoomAt(view, 0.8, 3, 5, bounds);
      expect(view).toEqual(FIT);
      for (const [key, value] of Object.entries(zoomedRect(bounds.rect, view))) {
        expect(value).toBeCloseTo(bounds.rect[key as keyof Rect], 6);
      }
    });
  });

  it('a whole picture cannot be pushed aside', () => {
    for (const bounds of BOUNDS) expect(panBy(FIT, 300, -200, bounds)).toEqual(FIT);
  });
});

describe('the eye following the view', () => {
  it('arrives exactly, from anywhere, at any frame rate', () => {
    const random = seeded(40);
    BOUNDS.forEach((bounds, seed) => {
      const target = play(bounds, 300 + seed, () => {});
      let view = play(bounds, 400 + seed, () => {});
      let seconds = 0;
      while (view !== target && seconds < 3) {
        const dt = anyStep(random);
        seconds += dt;
        view = followView(view, target, dt);
        expect(allFinite(view) && view.zoom > 0).toBe(true);
      }
      expect(view).toBe(target);
    });
  });
});

describe('a window that changes its size', () => {
  it('leaves an enlarged picture as large as it was, with the same spot in the middle, as far as that is possible', () => {
    BOUNDS.forEach((was, seed) => {
      const now = BOUNDS.find((b) => b.vw === was.vh && b.vh === was.vw && Math.abs(b.rect.h / b.rect.w - was.rect.h / was.rect.w) < 1e-9) ??
        { ...was, vw: was.vw * 0.8, vh: was.vh * 1.1 };
      const view = play(was, 500 + seed, () => {});
      const [before, after] = [zoomedRect(was.rect, view), zoomedRect(now.rect, carriedOver(view, was, now))];
      expect(isKept(after.x, after.w, now.vw) && isKept(after.y, after.h, now.vh)).toBe(true);
      const zoom = before.w / now.rect.w;
      if (view.zoom > 1 && zoom > 1 && zoom < now.max) expect(after.w).toBeCloseTo(before.w, 6);
    });
  });

  it('shows a whole picture whole', () => {
    for (const bounds of BOUNDS) expect(carriedOver(FIT, bounds, { ...bounds, vw: 500, vh: 700 })).toBe(FIT);
  });
});
