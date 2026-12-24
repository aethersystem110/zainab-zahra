/** The colour of the page is always painted, never switched: whatever a visitor does, and whenever. */
import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import type { AppState } from '../../src/app/state.ts';
import { DEEDS, pick, seeded, Visitor } from './app.fixture.ts';

type Shares = ReadonlyMap<string, number>;

/** How much of the page has which colour. */
const sharesOf = ({ scene }: Visitor): Shares => {
  const { from, to, f } = scene;
  const [one, other] = [String(from.page), String((to ?? from).page)];
  return one === other ? new Map([[one, 1]]) : new Map([[one, 1 - f], [other, f]]);
};

/** The share of the page that has another colour in the next frame. */
const cut = (before: Shares, after: Shares): number =>
  1 - [...before].reduce((same, [colour, share]) => same + Math.min(share, after.get(colour) ?? 0), 0);

/** The largest change of the page between two frames while something is done to it. */
const largestCut = (v: Visitor, frames: number, does: (i: number) => void = () => undefined): number => {
  let [largest, before] = [0, sharesOf(v)];
  v.onFrame = () => {
    const after = sharesOf(v);
    [largest, before] = [Math.max(largest, cut(before, after)), after];
  };
  for (let i = 0; i < frames; i += 1) {
    does(i);
    v.frame();
  }
  v.onFrame = () => undefined;
  return largest;
};

const SMALL = 0.12;
const at = (ms: number): number => Math.round(ms / 16.7);
const dab = (hex: string) => (s: AppState): AppState => act.paintPage(s, hex);

describe('the page is painted and never switched', () => {
  test('when the deck is turned during the opening scene', () => {
    for (let moment = 100; moment <= 1900; moment += 200) {
      const v = new Visitor({ withIntro: true });
      expect(largestCut(v, 260, (i) => i === at(moment) && v.clicks(1)), `${moment} ms`).toBeLessThan(SMALL);
      expect(v.front).toBe(1);
    }
  });

  test('when a painted page is closed and the deck turned right after it', () => {
    for (const pause of [60, 300, 500, 800, 1100]) {
      const v = new Visitor({ mode: 'work', work: 2 });
      const does = (i: number): void => {
        if (i === 0) v.does(dab('#1a2b3c'));
        if (i === at(1200)) v.does(act.close);
        if (i === at(1200 + pause)) v.clicks(1);
      };
      expect(largestCut(v, 330, does), `${pause} ms`).toBeLessThan(SMALL);
      // so soon after the click on Close the deck does not listen yet
      const front = pause < 100 ? 2 : 3;
      expect([v.front, String(v.scene.from.page)]).toEqual([front, String(new Visitor({ work: front }).scene.from.page)]);
    }
  });

  test('when a second dab, the next painting or the end of the visit follows a dab at once', () => {
    const then: Readonly<Record<string, (v: Visitor) => void>> = {
      dab: (v) => v.does(dab('#f0e0c0')),
      next: (v) => v.doesNow((s, now) => act.step(s, 1, now)),
      close: (v) => v.does(act.close),
      about: (v) => v.does(act.showAbout),
      back: (v) => v.does((s) => act.paintPage(s, null)),
    };
    for (const [name, second] of Object.entries(then)) {
      for (const pause of [50, 200, 400, 700]) {
        const v = new Visitor({ mode: 'work', work: 2 });
        const does = (i: number): void => {
          if (i === 0) v.does(dab('#1a2b3c'));
          if (i === at(pause)) second(v);
        };
        expect(largestCut(v, 330, does), `${name} after ${pause} ms`).toBeLessThan(SMALL);
        expect(v.still).toBe(true);
      }
    }
  });

  test('when a painting is clicked while the page is still being painted', () => {
    for (let pause = 0; pause <= 1400; pause += 100) {
      const v = new Visitor();
      const does = (i: number): void => {
        if (i < 3) v.clicks(1);
        if (i === at(pause) + 3) v.does(act.openFront);
      };
      expect(largestCut(v, 260, does), `${pause} ms`).toBeLessThan(SMALL);
      expect(v.state.mode).toBe('work');
    }
  });

  test('when a painting far away in the pile is asked for', () => {
    const v = new Visitor();
    expect(largestCut(v, 200, (i) => i === 0 && v.does((s) => act.goToWork(s, 6)))).toBeLessThan(SMALL);
    expect(v.front).toBe(6);
  });

  test('whatever visitors do, in any order', () => {
    // a filter may bring up a painting that is not in the pile
    const names = Object.keys(DEEDS).filter((name) => !['pickFilter', 'resize'].includes(name));
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      const v = new Visitor();
      const largest = largestCut(v, 400, () => {
        if (random() < 0.12) DEEDS[pick(random, names)]!(v, random);
      });
      expect(largest, `seed ${seed}`).toBeLessThan(SMALL);
    }
  });
});

describe('a colour from the palette', () => {
  const DARK = '#1a2b3c';
  const page = (v: Visitor): string => String(v.scene.from.page);
  const own = (work: number): string => page(new Visitor({ work }));
  const painted = (): Visitor => new Visitor({ mode: 'work', work: 2 }).does(dab(DARK)).waits(1);

  test('stays on the page as long as the painting is open, and leaves with it', () => {
    const v = painted();
    expect([v.still, v.scene.to]).toEqual([true, null]);
    expect(page(v)).not.toBe(own(2));
    v.does(act.close).settle();
    expect(page(v)).toBe(own(2));
  });

  test('is under the next painting while that is painted over it, and gone when the visitor comes back', () => {
    const v = painted();
    const dark = page(v);
    v.doesNow((s, now) => act.step(s, 1, now)).frames(16);
    expect(page(v)).toBe(dark);
    v.settle();
    expect(page(v)).toBe(own(3));
    v.doesNow((s, now) => act.step(s, -1, now)).settle();
    expect([page(v), v.state.tint, v.state.wash]).toEqual([own(2), null, null]);
  });

  test('that is picked while the page is still on its way is painted after it', () => {
    const v = new Visitor({ mode: 'work', work: 2 }).doesNow((s, now) => act.step(s, 1, now)).frames(20);
    v.does(dab(DARK)).settle();
    expect(v.front).toBe(3);
    expect([page(v), v.state.tint?.slot]).toEqual([page(painted()), 3]);
  });

  test('is painted without delay when a visitor picks one after the other', () => {
    const v = new Visitor({ mode: 'work', work: 2 });
    for (const hex of ['#a03020', '#204080', '#e0d0b0', DARK]) v.does(dab(hex)).frames(4);
    expect(v.settle()).toBeLessThan(1.6);
    expect(page(v)).toBe(page(painted()));
  });
});
