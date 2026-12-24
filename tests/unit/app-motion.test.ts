import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { groundIsStill, pageOf } from '../../src/core/ground.ts';
import { Visitor } from './app.fixture.ts';

const next = (v: Visitor, by = 1): Visitor => v.doesNow((s, now) => act.step(s, by, now));

/** The slot whose colour the page shows. */
const pageOn = ({ state }: Visitor): number =>
  groundIsStill(state.ground, state.deck.pos.x) ? state.deck.pos.x : pageOf(state.ground);

/** Runs for some seconds and counts how often the page changed its colour on the way. */
const changesOfPage = (v: Visitor, seconds: number, each: (frame: number) => void): number => {
  let [changes, was] = [0, pageOn(v)];
  for (let i = 0; i < Math.round((seconds * 1000) / v.every); i += 1) {
    each(i);
    v.frame();
    if (pageOn(v) !== was) [changes, was] = [changes + 1, pageOn(v)];
  }
  return changes;
};

describe('a visitor who asked for less motion and holds a key down', () => {
  const holding = (v: Visitor): number => changesOfPage(v, 4, (i) => i % 2 === 0 && next(v));

  test('sees at most two and a half paintings a second, not thirty', () => {
    expect(holding(new Visitor({ calm: true, count: 14 }))).toBeLessThanOrEqual(10);
  });

  test('comes to rest on a whole folio soon after letting go', () => {
    const v = new Visitor({ calm: true, count: 14 });
    holding(v);
    expect(v.settle()).toBeLessThan(0.6);
    expect(v.state.deck.pos.x).toBe(v.state.deck.target);
  });

  test('still gets a single painting with the next frame', () => {
    const v = new Visitor({ calm: true });
    expect(next(v).frame().state.deck.pos.x).toBe(1);
  });
});

describe('a click on a painting that has not arrived yet', () => {
  /** Seconds until something can be seen of the opening. */
  const wait = (frames: number, by: number): number => {
    const v = new Visitor();
    next(v, by).frames(frames).does(act.openFront);
    const start = v.now;
    while (v.state.open.x < 0.05 && v.now - start < 5000) v.frame();
    return (v.now - start) / 1000;
  };

  test('is answered in less than half a second, whenever it comes', () => {
    const waits = [0, 3, 6, 10, 16, 24, 36, 48].flatMap((frames) => [wait(frames, 1), wait(frames, -1)]);
    expect(Math.max(...waits)).toBeLessThan(0.5);
  });

  test('does not make the painting jump', () => {
    const v = new Visitor();
    next(v).frames(5).does(act.openFront);
    let was = v.state.deck.pos.x;
    for (let i = 0; i < 90; i += 1) {
      const now = v.frame().state.deck.pos.x;
      expect(Math.abs(now - was)).toBeLessThan(0.16);
      was = now;
    }
  });
});

describe('looking at one colour of a painting', () => {
  const [RED, BLUE] = ['#a03020', '#1a2b3c'];
  const front = (v: Visitor) => v.scene.folios.find((f) => f.pose.depth === 0)!;

  test('begins only when the pointer rests on a dab, not when it passes over it', () => {
    const v = new Visitor({ mode: 'work' });
    for (const hex of [RED, BLUE, '#f0e0c0', RED, BLUE]) {
      v.does((s) => act.isolate(s, hex)).frames(4);
      expect(front(v).only).toBeNull();
    }
    v.waits(0.25);
    expect(front(v).only!.amount).toBeGreaterThan(0.3);
  });

  test('goes from one colour to the next without a jump', () => {
    const v = new Visitor({ mode: 'work' });
    v.does((s) => act.isolate(s, RED)).waits(1.5);
    const from = front(v).only!.lab;
    v.does((s) => act.isolate(s, BLUE));
    const way = Array.from({ length: 90 }, () => front(v.frame()).only!.lab);
    const far = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((x, i) => x - b[i]!));
    const whole = far(from, way.at(-1)!);
    expect(whole).toBeGreaterThan(0.1);
    [from, ...way].slice(1).forEach((lab, i) => expect(far(lab, [from, ...way][i]!)).toBeLessThan(whole * 0.2));
    expect(v.settle()).toBeLessThan(1.5);
  });

  test('starts with the new colour when the old one has gone', () => {
    const v = new Visitor({ mode: 'work' });
    v.does((s) => act.isolate(s, RED)).waits(1);
    const red = front(v).only!.lab;
    v.does((s) => act.isolate(s, null)).settle();
    v.does((s) => act.isolate(s, BLUE)).waits(0.2);
    const blue = front(v).only!.lab;
    v.waits(1);
    expect(front(v).only!.lab).toEqual(blue);
    expect(blue).not.toEqual(red);
  });
});

describe('the page while the hand goes fast', () => {
  test('sets out towards the painting the deck is going to, also when that lies behind it', () => {
    const v = new Visitor({ work: 6 });
    next(v, 1).frames(2);
    for (let i = 0; i < 3; i += 1) next(v, -1);
    // the deck is still a little past 6 when the page is free again, but it is on its way to 4
    const towards = [v.state.ground];
    while (!v.still) towards.push(v.frame().state.ground);
    const starts = towards.filter((g, i) => i > 0 && g.from !== g.to && (g.from !== towards[i - 1]!.from || g.to !== towards[i - 1]!.to));
    expect(starts.every((g) => g.to >= 4 && g.to <= 7)).toBe(true);
    expect(starts.filter((g) => g.to > g.from).length).toBeLessThanOrEqual(1);
  });

  test('changes at most once when three folios are turned back in one go', () => {
    const v = new Visitor({ work: 8 });
    const changes = changesOfPage(v, 3, (i) => i < 3 && next(v, -1));
    expect([changes <= 2, pageOn(v)]).toEqual([true, 5]);
  });
});

describe('scrolling right after something was closed', () => {
  const heardAfter = (mode: 'work' | 'about', scroll: (v: Visitor) => Visitor): number => {
    const v = new Visitor({ mode, work: 2 });
    v.does(act.close);
    const start = v.now;
    const before = v.state.deck.target;
    while (v.state.deck.target === before && v.now - start < 5000) {
      v.frame();
      scroll(v);
    }
    return (v.now - start) / 1000;
  };

  test('is heard after a third of a second', () => {
    for (const go of [(v: Visitor) => v.scrolls(30), (v: Visitor) => v.clicks(1)]) {
      expect(heardAfter('work', go)).toBeLessThan(0.34);
      expect(heardAfter('about', go)).toBeLessThan(0.34);
    }
  });

  test('turns the deck and never the folio with the text on its back', () => {
    const v = new Visitor({ mode: 'about', work: 2 });
    v.does(act.close);
    for (let i = 0; i < 60; i += 1) {
      next(v).frame();
      expect(v.folios.filter((f) => f.turned > 0).every((f) => f.slot === 2)).toBe(true);
    }
  });
});
