import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { ALL_THERE, looks, Visitor, type Change } from './app.fixture.ts';

/** The full scan is left out, because it is mixed in without any motion. */
const calmVisitor = (mode: 'deck' | 'work' | 'about' = 'deck'): Visitor =>
  new Visitor({ calm: true, mode, work: 2, supply: () => ({ ...ALL_THERE, hasScan: () => false }) });

const changesAtOnce = (v: Visitor, change: Change): void => {
  v.does(change).frames(2);
  const seen = looks(v);
  expect(v.frame().still).toBe(true);
  v.waits(3);
  expect(looks(v)).toEqual(seen);
};

describe('a visitor who asked for less motion', () => {
  test.each<[string, 'deck' | 'work' | 'about', Change]>([
    ['the next folio', 'deck', (s) => act.step(s, 1, 0)],
    ['a folio from behind', 'deck', (s) => act.bringForward(s, 5)],
    ['a work far away', 'deck', (s) => act.goToWork(s, 9)],
    ['a filter', 'deck', (s) => act.pickFilter(s, 'miniature')],
    ['an opened painting', 'deck', act.openFront],
    ['the text about her', 'deck', act.showAbout],
    ['the way back from a painting', 'work', act.close],
    ['the way back from the text', 'about', act.close],
    ['the next opened painting', 'work', (s) => act.step(s, 1, 0)],
    ['a painting close up', 'work', (s) => act.zoom(s, 5, 300, 300)],
    ['a painting at real size', 'work', (s) => act.setLifeSize(s, true)],
    ['another page colour', 'work', (s) => act.paintPage(s, '#a03020')],
  ])('gets %s at once', (_, mode, change) => changesAtOnce(calmVisitor(mode), change));

  test('sees no opening scene', () => {
    const v = new Visitor({ calm: true, withIntro: true });
    expect(v.state.intro.brush).toBe(1);
    expect(v.scene.field).toBeNull();
  });

  test('never sees a folio between two places while nobody holds the deck', () => {
    const v = calmVisitor();
    for (const by of [1, 2, -1, -3]) {
      v.doesNow((s, now) => act.step(s, by, now));
      for (let i = 0; i < 20; i += 1) expect(Number.isInteger(v.frame().state.deck.pos.x)).toBe(true);
    }
  });

  test('can still pull the deck with a finger', () => {
    const v = calmVisitor();
    v.doesNow(act.grab);
    for (let i = 1; i <= 10; i += 1) v.doesNow((s, now) => act.pull(s, 2 + i / 14, now)).frame();
    v.doesNow((s, now) => act.letGo(s, 1, now)).settle();
    expect(v.front).toBe(3);
  });

  test('turns the deck with a slow trackpad', () => {
    const v = calmVisitor();
    for (let i = 0; i < 60; i += 1) v.scrolls(11).frame();
    v.settle();
    expect(v.front).toBeGreaterThan(2);
  });

  test('gets as far with a fast trackpad as everybody else', () => {
    const swipe = (v: Visitor): number => {
      for (let i = 0; i < 20; i += 1) v.scrolls(30).frame();
      v.settle();
      return act.frontSlot(v.state);
    };
    expect(Math.abs(swipe(calmVisitor()) - swipe(new Visitor({ work: 2 })))).toBeLessThanOrEqual(1);
  });

  test('gets one colour of the painting at once when the pointer rests on its dab', () => {
    const v = calmVisitor('work');
    v.does((s) => act.isolate(s, '#a03020'));
    const amounts = Array.from({ length: 12 }, () => v.frame().state.only.amount);
    expect([...new Set(amounts)]).toEqual([0, 1]);
    expect(v.still).toBe(true);
  });

  test('sees no painting spring back', () => {
    const v = calmVisitor('work');
    const before = looks(v);
    v.does((s) => act.zoom(s, 0.5, 700, 400)).frames(2);
    expect(looks(v)).toEqual(before);
    v.settle(2);
    expect(looks(v)).toEqual(before);
  });
});
