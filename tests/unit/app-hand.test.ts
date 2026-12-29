import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { frameOf } from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { looks, Visitor, type Visit } from './app.fixture.ts';

const PHONE = [390, 844] as const;
const SIDEWAYS = [844, 390] as const;
const LAPTOP = [1440, 900] as const;

const visit = (window: readonly [number, number], change: Partial<Visit> = {}): Visitor => new Visitor({ window, ...change });
const opened = (window: readonly [number, number], change: Partial<Visit> = {}): Visitor => visit(window, { mode: 'work', ...change });

/** The painting that lies nearest to the front, or the one that lies there at rest. */
const picture = (v: Visitor, slot = act.frontSlot(v.state)): Rect => v.folios.find((f) => f.slot === slot)!.picture;
const middleOf = ({ x, y, w, h }: Rect): readonly [number, number] => [x + w / 2, y + h / 2];
const middle = (v: Visitor): readonly [number, number] => middleOf(picture(v));

/** A place on the strip of a folio behind the front one. */
const onStrip = (v: Visitor, depth: number): readonly [number, number] => {
  const [folio, nearer] = [depth, depth - 1].map((d) => v.folios.find((f) => f.depth === d)!.paper) as [Rect, Rect];
  return [folio.x + folio.w / 2, (folio.y + nearer.y) / 2];
};

describe('a tap', () => {
  test('opens the painting in front, brings one behind it forward, and leaves the bare page alone', () => {
    for (const window of [PHONE, SIDEWAYS, LAPTOP]) {
      const v = visit(window);
      expect(v.taps(3, window[1] / 2).state.mode).toBe('deck');
      v.taps(...onStrip(v, 2)).settle();
      expect([v.state.mode, v.front]).toEqual(['deck', 2]);
      v.taps(...middle(v)).settle();
      expect([v.state.mode, v.state.open.x, v.front]).toEqual(['work', 1, 2]);
    }
  });

  test('that is given twice opens the painting once and does not enlarge it as well', () => {
    const v = visit(PHONE);
    const [x, y] = middle(v);
    v.taps(x, y).waits(0.18).taps(x, y).settle();
    expect(looks(v)).toEqual(looks(opened(PHONE)));
  });

  test('brings an opened painting closer, and only the next one after a while shows it whole again', () => {
    const v = opened(PHONE);
    const [x, y] = middle(v);
    v.taps(x, y).waits(0.2).taps(x, y).settle();
    expect(v.state.view.zoom).toBeCloseTo(3, 6);
    v.taps(x, y).settle();
    expect(v.state.view.zoom).toBe(1);
  });

  test('beside an opened painting puts it back', () => {
    const v = opened(LAPTOP);
    expect(v.taps(12, 450).state.mode).toBe('deck');
  });
});

describe('one finger on the deck', () => {
  /** How the front folio and the finger move after the finger has set out. */
  const follow = (v: Visitor, dx: number, dy: number): { readonly folio: readonly number[]; readonly finger: readonly number[] } => {
    const [x, y] = middle(v);
    const length = Math.hypot(dx, dy);
    const begun = [x + (dx / length) * 10, y + (dy / length) * 10] as const;
    v.down(x, y).frame().movesTo(...begun);
    const before = picture(v, 0);
    v.drags({ 1: [dx, dy] }).waits(0.4);
    const after = picture(v, 0);
    return { folio: [after.x + after.w / 2 - before.x - before.w / 2, after.y - before.y], finger: [dx, dy] };
  };

  test('takes the folio with it, down or to the left', () => {
    const down = follow(visit(PHONE), 0, 150);
    expect(down.folio[1]).toBeGreaterThan(120);
    expect(down.folio[1]).toBeLessThan(200);
    const aside = follow(visit(PHONE), -150, 0);
    expect(aside.folio[0]).toBeCloseTo(-150, 0);
    expect(Math.abs(aside.folio[1]!)).toBeLessThan(0.5);
  });

  test('begins without a jump', () => {
    for (const [dx, dy] of [[0, 9], [-9, 0], [9, 0], [0, -9]] as const) {
      for (const v of [visit(PHONE), opened(PHONE), opened(LAPTOP)]) {
        const [x, y] = middle(v);
        const before = picture(v);
        const after = picture(v.down(x, y).movesTo(x + dx, y + dy).frame());
        expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1.5);
      }
    }
  });

  test('turns to the next painting or the one before, whichever way it goes', () => {
    for (const [dx, dy, front] of [[0, 330, 1], [0, -330, 11], [-260, 0, 1], [260, 0, 11]] as const) {
      const v = visit(PHONE);
      v.down(...middle(v)).drags({ 1: [dx, dy] }).up().settle();
      expect([v.front, v.state.mode], `${dx} ${dy}`).toEqual([front, 'deck']);
      expect(v.folios.map((f) => f.paper)).toEqual(visit(PHONE, { work: front }).folios.map((f) => f.paper));
    }
  });

  test('leaves the deck as it was when it goes back', () => {
    const v = visit(PHONE);
    const before = looks(v);
    v.down(...middle(v)).drags({ 1: [-120, 0] }).drags({ 1: [115, 0] }).waits(0.2).up().settle();
    expect(looks(v)).toEqual(before);
  });

  test('turns one folio with a short quick movement', () => {
    for (const [dx, dy] of [[0, 90], [-90, 0]] as const) {
      const v = visit(PHONE);
      v.down(...middle(v)).drags({ 1: [dx, dy] }, 4).up().settle();
      expect(v.front, `${dx} ${dy}`).toBe(1);
    }
  });

  test('shows the whole next painting behind one that goes to the side, and nothing under its upper edge at once', () => {
    const v = visit(PHONE);
    const strip = v.folios.find((f) => f.depth === 1)!.bottom!;
    v.down(...middle(v)).movesTo(middle(v)[0] - 9, middle(v)[1]).drags({ 1: [-12, 0] }, 2);
    const front = v.folios.find((f) => f.slot === 0)!;
    expect(front.paper.y).toBeGreaterThan(strip - 1.5);
    expect(front.paper.w).toBeCloseTo(v.state.frame.folio.w, 6);
    v.drags({ 1: [-200, 0] });
    expect(v.folios.find((f) => f.slot === 1)).toMatchObject({ visible: 1, bottom: null });
  });
});

describe('a finger that rests', () => {
  test('makes the painting in front lean towards it until it is lifted', () => {
    const v = visit(PHONE);
    const before = looks(v);
    const [x, y] = middle(v);
    v.down(x - 80, y).rests().waits(0.5);
    expect(v.state.near).toBe(true);
    expect(v.state.tilt[0]).toBeLessThan(-0.01);
    expect([v.state.mode, v.front, v.state.deck.held]).toEqual(['deck', 0, false]);
    v.up().settle();
    expect([v.state.mode, v.state.near, ...v.state.tilt]).toEqual(['deck', false, 0, 0]);
    expect(looks(v).folios).toEqual(before.folios);
  });

  test('still turns the deck when it moves on, however long it has rested', () => {
    for (const [dx, dy] of [[-300, 0], [0, 320]] as const) {
      const [quick, rested] = [visit(PHONE), visit(PHONE)];
      quick.down(...middle(quick)).drags({ 1: [dx, dy] }).up().settle();
      rested.down(...middle(rested)).rests().waits(0.6).drags({ 1: [dx, dy] }).up();
      expect([rested.state.near, ...rested.state.tiltTarget]).toEqual([false, 0, 0]);
      rested.settle();
      expect([rested.state.mode, rested.front], `${dx} ${dy}`).toEqual(['deck', quick.front]);
      expect(rested.front).toBe(1);
    }
  });

  test('asks for nothing on the page, on the folios behind and in an opened painting', () => {
    const asks = (v: Visitor, x: number, y: number): boolean => v.down(x, y).rests().state.near;
    const deck = visit(PHONE);
    expect([asks(deck, ...onStrip(deck, 1)), asks(visit(PHONE), 2, 830), asks(opened(PHONE), 195, 400)]).toEqual([false, false, false]);
  });

  test('is still a tap when nobody waited for it, or when it was only a slow one', () => {
    const quick = visit(PHONE);
    expect(quick.down(...middle(quick)).waits(0.2).up().state.mode).toBe('work');
    const slow = visit(PHONE);
    expect(slow.down(...middle(slow)).rests().state.near).toBe(true);
    slow.waits(0.2).up();
    expect([slow.state.mode, slow.state.near]).toEqual(['work', false]);
    expect(slow.settle()).toBeLessThan(5);
    expect(looks(slow).folios).toEqual(looks(opened(PHONE)).folios);
  });

  test('is no tap once it has looked for a while, or has moved', () => {
    const long = visit(PHONE);
    expect(long.down(...middle(long)).rests().waits(0.4).up().state.mode).toBe('deck');
    const moved = visit(PHONE);
    expect(moved.down(...middle(moved)).rests().drags({ 1: [16, 0] }, 3).up().state.mode).toBe('deck');
  });
});

describe('two fingers', () => {
  /** Two fingers beside each other in the middle of the painting. */
  const hold = (v: Visitor, apart = 120): Visitor => {
    const [x, y] = middle(v);
    return v.down(x - apart / 2, y).down(x + apart / 2, y, 2);
  };

  test('that spread on the deck open the painting in front; together they do nothing', () => {
    const v = hold(visit(PHONE)).drags({ 1: [-8, 0], 2: [8, 0] });
    expect(v.state.mode).toBe('deck');
    expect(v.drags({ 1: [-10, 0], 2: [10, 0] }).state.mode).toBe('work');
    expect(hold(visit(PHONE), 200).drags({ 1: [70, 0], 2: [-70, 0] }).up().up(2).state.mode).toBe('deck');
  });

  test('enlarge an opened painting around the spot between them', () => {
    const v = hold(opened(PHONE));
    const [x, y] = middle(v);
    v.drags({ 1: [-60, -30], 2: [60, 30] }).waits(0.6);
    expect(v.state.view.zoom).toBeCloseTo(Math.hypot(240, 60) / 120, 3);
    const [nx, ny] = middle(v);
    expect([nx, ny]).toEqual([expect.closeTo(x, 0), expect.closeTo(y, 0)]);
  });

  test('push a whole painting away and hold it there', () => {
    const v = hold(opened(PHONE), 240);
    const whole = picture(v).w;
    v.drags({ 1: [25, 0], 2: [-25, 0] }).waits(0.8);
    const held = picture(v).w;
    // at the deck it is nearly as large, so on a phone it gives way by a finger's breadth and no more
    expect(held).toBeLessThan(whole * 0.99);
    v.waits(1);
    expect(picture(v).w).toBeCloseTo(held, 3);
    v.up().up(2).settle();
    expect(looks(v)).toEqual(looks(opened(PHONE)));
  });

  test('put it back when they have come close enough, lifted or not', () => {
    const lifted = hold(opened(PHONE), 240).drags({ 1: [38, 0], 2: [-38, 0] });
    expect(lifted.state.mode).toBe('work');
    expect(lifted.up().state.mode).toBe('deck');
    expect(hold(opened(PHONE), 240).drags({ 1: [70, 0], 2: [-70, 0] }).state.mode).toBe('deck');
  });

  test('leave nothing to the last finger by accident', () => {
    const v = hold(opened(PHONE), 240).drags({ 1: [70, 0], 2: [-70, 0] }).up(2);
    v.drags({ 1: [-120, 0] }, 5).up().settle();
    expect([v.state.mode, v.front]).toEqual(['deck', 0]);
  });

  test('can become one that goes on moving the enlarged painting, without a jump', () => {
    const v = hold(opened(PHONE)).drags({ 1: [-90, 0], 2: [90, 0] }).waits(0.6);
    const before = middle(v);
    v.up(2).frame();
    expect(middle(v)).toEqual(before);
    v.drags({ 1: [40, 0] });
    expect(middle(v)[0] - before[0]).toBeGreaterThan(20);
    expect(middle(v)[0] - before[0]).toBeLessThanOrEqual(40);
  });
});

describe('one finger on an opened painting', () => {
  test('pulls it up or down out of its place; from close by it springs back', () => {
    for (const window of [PHONE, LAPTOP]) {
      for (const dy of [70, -70]) {
        const v = opened(window);
        const [x, y] = middle(v);
        v.down(x, y).drags({ 1: [0, dy] }).waits(0.3);
        expect(Math.sign(middle(v)[1] - y)).toBe(Math.sign(dy));
        expect(Math.abs(middle(v)[1] - y)).toBeGreaterThan(40);
        v.up().settle();
        expect(looks(v)).toEqual(looks(opened(window)));
      }
    }
  });

  test('puts it back from farther away, or with a quick movement', () => {
    for (const dy of [170, -170]) {
      const v = opened(PHONE);
      expect(v.down(...middle(v)).drags({ 1: [0, dy] }).waits(0.3).up().state.mode).toBe('deck');
    }
    const thrown = opened(PHONE);
    expect(thrown.down(...middle(thrown)).drags({ 1: [0, 80] }, 4).up().state.mode).toBe('deck');
    expect(looks(thrown.settle() < 9 ? thrown : opened(PHONE))).toEqual(looks(visit(PHONE)));
  });

  test('catches it on its way back without a jump', () => {
    const v = opened(PHONE);
    v.down(...middle(v)).drags({ 1: [0, 90] }).waits(0.2).up().frames(3);
    const before = middle(v);
    const [x, y] = before;
    v.down(x, y).movesTo(x, y + 8).frame();
    expect(Math.abs(middle(v)[1] - before[1])).toBeLessThan(6);
  });

  test('turns to the next painting sideways, which stays under the finger on its way', () => {
    for (const window of [PHONE, SIDEWAYS, LAPTOP]) {
      for (const [dx, front] of [[-200, 1], [200, 11]] as const) {
        const v = opened(window);
        const [x, y] = middle(v);
        // to the left this one goes, to the right the one before it comes back
        const [slot, begin] = dx < 0 ? [0, x] : [-1, middleOf(picture(v, -1))[0]];
        v.down(x, y).movesTo(x + Math.sign(dx) * 10, y).drags({ 1: [dx / 2, 0] }).waits(0.4);
        const [nowX, nowY] = middleOf(picture(v, slot));
        if (dx < 0) expect([nowX - begin, nowY]).toEqual([expect.closeTo(dx / 2, 0), expect.closeTo(y, 6)]);
        else expect(nowX).toBeGreaterThan(-picture(v, slot).w / 2);
        v.drags({ 1: [dx * 0.4, 0] }, 6).up().settle();
        expect([v.state.mode, v.front], `${window} ${dx}`).toEqual(['work', front]);
        const [pictures, fresh] = [v, opened(window, { work: front })].map((w) => w.folios.map((f) => [f.work, f.picture, f.alpha]));
        expect(pictures).toEqual(fresh);
      }
    }
  });
});

describe('an enlarged painting', () => {
  const enlarged = (change: Partial<Visit> = {}): Visitor => {
    const v = opened(PHONE, change);
    v.does((s) => act.zoom(s, 5, ...middle(v))).settle();
    return v;
  };

  test('goes on for a while when it is thrown, and comes to rest', () => {
    const v = enlarged();
    v.down(195, 300).drags({ 1: [90, 60] }, 5).up();
    const [x, y] = middle(v);
    v.frames(6);
    expect(middle(v)[0]).toBeGreaterThan(x + 20);
    expect(middle(v)[1]).toBeGreaterThan(y + 10);
    expect(v.settle()).toBeLessThan(2.5);
  });

  test('stops as soon as a finger touches it', () => {
    const v = enlarged();
    v.down(195, 300).drags({ 1: [90, 0] }, 5).up().frames(4).down(200, 300).frame();
    const there = middle(v);
    v.waits(0.3);
    expect(middle(v)).toEqual(there);
  });

  test('stays where it is when the finger stood still, or when a visitor wants less motion', () => {
    for (const v of [enlarged(), enlarged({ calm: true })]) {
      v.down(195, 300).drags({ 1: [90, 0] }, 5);
      if (!v.state.calm) v.waits(0.2);
      v.up().frame();
      const there = middle(v);
      v.waits(0.3);
      expect(middle(v)).toEqual(there);
    }
  });

  test('keeps its size and its middle when the phone is turned', () => {
    const v = enlarged();
    v.down(195, 300).drags({ 1: [70, -40] }).waits(0.2).up().settle();
    const [before, size] = [picture(v), v.state.frame];
    const spot = [(size.vw / 2 - before.x) / before.w, (size.vh / 2 - before.y) / before.h];
    v.does((s) => act.resize(s, frameOf(...SIDEWAYS))).settle();
    const after = picture(v);
    expect(after.w).toBeCloseTo(before.w, 3);
    expect([(422 - after.x) / after.w, (195 - after.y) / after.h]).toEqual([expect.closeTo(spot[0]!, 6), expect.closeTo(spot[1]!, 6)]);
  });
});

describe('a gesture that is interrupted', () => {
  test('by the browser neither opens nor throws anything', () => {
    const v = visit(PHONE);
    expect(v.down(...middle(v)).up(1, false).state.mode).toBe('deck');
    const pulled = opened(PHONE);
    pulled.down(...middle(pulled)).drags({ 1: [0, 80] }, 4).up(1, false).settle();
    expect(looks(pulled)).toEqual(looks(opened(PHONE)));
  });

  test('by the keyboard comes to rest all the same', () => {
    const v = opened(PHONE);
    v.down(...middle(v)).drags({ 1: [0, 80] }).does(act.close);
    expect(v.settle()).toBeLessThan(3);
    v.up();
    expect(looks(v)).toEqual(looks(visit(PHONE)));
  });

  test('by a third finger goes on as if nothing had happened', () => {
    const v = opened(PHONE);
    v.down(100, 300).down(200, 300, 2).down(300, 500, 3);
    expect(v.hand.contacts).toHaveLength(2);
    expect(v.up(3).hand.contacts).toHaveLength(2);
  });
});

describe('two fingers on a trackpad', () => {
  /** What browsers send for them: small turns of a wheel with Ctrl held down. */
  const spread = (v: Visitor, steps: number, deltaY = -2.4): Visitor => {
    for (let i = 0; i < steps; i += 1) v.scrolls(deltaY, { ctrlKey: true }).frame();
    return v;
  };

  test('that spread open the painting in front, once, and go on bringing it closer', () => {
    const v = spread(visit(LAPTOP), 4);
    expect(v.state.mode).toBe('deck');
    expect(spread(v, 4).state.mode).toBe('work');
    v.waits(1);
    spread(v, 30).settle();
    expect(v.state.view.zoom).toBeGreaterThan(1.8);
    expect(v.front).toBe(0);
  });

  test('that come together or only tremble leave the deck alone', () => {
    const v = spread(visit(LAPTOP), 30, 2.4);
    for (let i = 0; i < 30; i += 1) spread(v, 1, i % 2 ? 2 : -2);
    expect([v.state.mode, v.front, v.state.deck.pos.x]).toEqual(['deck', 0, 0]);
  });

  test('are not mistaken for a wheel that is turned with Ctrl held down, which goes one level at a time', () => {
    const v = opened(LAPTOP).scrolls(-120, { ctrlKey: true, wheelDeltaY: 120 });
    v.settle();
    expect(v.state.view.zoom).toBeCloseTo(1.32, 6);
  });
});
