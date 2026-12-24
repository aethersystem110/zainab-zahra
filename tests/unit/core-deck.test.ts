import { describe, expect, it } from 'vitest';
import {
  deckAt, deckIsStill, drag, goTo, hold, isNotch, release, restOf, scrollBy, tickDeck, turn, type Deck,
} from '../../src/core/deck.ts';
import { allFinite, anyStep, between, seeded, settle, wholeBetween } from './core.fixture.ts';

const NOW = 5000;

/** Anything a hand can do, in any order. */
const anything = (d: Deck, now: number, random: () => number): Deck => {
  const kind = wholeBetween(random, 0, 9);
  if (kind === 0) return turn(d, random() < 0.5 ? 1 : -1, now);
  if (kind === 1) return goTo(d, restOf(d) + wholeBetween(random, -6, 6));
  if (kind === 2) return hold(d, now);
  if (kind === 3 && d.held) return release(d, between(random, -40, 40), now);
  if (kind === 4 && d.held) return drag(d, d.target + between(random, -2, 2), now);
  return kind < 8 ? scrollBy(d, between(random, -900, 900), now) : d;
};

describe('the deck comes to rest', () => {
  it('exactly on a whole folio, from any position and speed, and says so', () => {
    const random = seeded(10);
    for (let run = 0; run < 400; run++) {
      const start = deckAt(wholeBetween(random, -50, 50));
      const x = start.target + between(random, -4, 4);
      const wild: Deck = {
        ...start,
        target: x + between(random, -4, 4),
        pos: { x, v: between(random, -40, 40) },
        tails: start.tails.map(() => x + between(random, -4, 4)),
        direction: wholeBetween(random, -1, 1),
      };
      const d = settle(wild, NOW, () => anyStep(random));
      expect(deckIsStill(d)).toBe(true);
      expect(Number.isInteger(d.pos.x)).toBe(true);
      expect([d.pos.v, ...d.tails.map((t) => t - d.pos.x)].every((n) => n === 0)).toBe(true);
    }
  });

  it('on the folio it promised, after any mixture of wheel, keys, clicks and fingers', () => {
    const random = seeded(11);
    for (let run = 0; run < 60; run++) {
      let d = deckAt(0);
      let now = NOW;
      for (let i = 0; i < 200; i++) {
        const dt = anyStep(random);
        now += dt * 1000;
        d = tickDeck(anything(d, now, random), now, dt);
        expect(allFinite(d)).toBe(true);
      }
      d = d.held ? release(d, 0, now) : d;
      const promised = restOf(d);
      d = settle(d, now, () => anyStep(random));
      expect(deckIsStill(d)).toBe(true);
      expect(d.pos.x - promised).toBe(0);
    }
  });

  it('within two seconds of one turn, and stays there', () => {
    let d = turn(deckAt(3), 1, NOW);
    for (let t = 0; t < 2000; t += 16) d = tickDeck(d, NOW + t, 0.016);
    expect(deckIsStill(d)).toBe(true);
    const later = tickDeck(d, NOW + 9000, 0.03);
    expect([later.pos, later.tails, later.target]).toEqual([d.pos, d.tails, d.target]);
  });

  it('but never while a hand holds it', () => {
    let d = drag(hold(deckAt(0), NOW), 0.4, NOW);
    for (let i = 0; i < 300; i++) d = tickDeck(d, NOW + i * 16, 0.016);
    expect(deckIsStill(d)).toBe(false);
    expect(d.pos.x).toBeCloseTo(0.4, 6);
  });
});

describe('one click of the wheel', () => {
  it('moves exactly one folio, up or down, from any folio', () => {
    for (let slot = -20; slot <= 20; slot++) {
      for (const way of [1, -1]) {
        const d = settle(turn(deckAt(slot), way, NOW), NOW);
        expect(d.pos.x - slot).toBe(way);
      }
    }
  });

  it('moves exactly one folio on from where the deck was heading', () => {
    const random = seeded(12);
    for (let run = 0; run < 300; run++) {
      const d = tickDeck(scrollBy(deckAt(0), between(random, -500, 500), NOW), NOW + 16, 0.016);
      const way = random() < 0.5 ? 1 : -1;
      expect(settle(turn(d, way, NOW + 20), NOW + 20).pos.x - restOf(d)).toBe(way);
    }
  });

  it('counts each of three quick clicks', () => {
    let d = deckAt(0);
    for (let i = 0; i < 3; i++) d = tickDeck(turn(d, 1, NOW + i * 40), NOW + i * 40, 0.016);
    expect(settle(d, NOW + 200).pos.x).toBe(3);
  });

  it('never sends the deck more than five folios ahead of the eye', () => {
    let d = deckAt(0);
    for (let i = 0; i < 80; i++) d = turn(d, 1, NOW);
    expect(restOf(d)).toBeLessThanOrEqual(5);
  });
});

describe('a trackpad and a finger', () => {
  it('a slight touch falls back, and a clear one turns one folio the way it went', () => {
    for (const way of [1, -1]) {
      expect(settle(scrollBy(deckAt(7), 12 * way, NOW), NOW).pos.x - 7).toBe(0);
      expect(settle(scrollBy(deckAt(7), 60 * way, NOW), NOW).pos.x - 7).toBe(way);
    }
  });

  it('a flick carries on to the next folio in its own direction', () => {
    for (const way of [1, -1]) {
      const d = drag(hold(deckAt(-3), NOW), -3 + way * 0.2, NOW);
      expect(settle(release(d, way * 5, NOW), NOW).pos.x + 3).toBe(way);
    }
  });

  it('letting go without having moved leaves the same folio in front', () => {
    expect(settle(release(hold(deckAt(4), NOW), 0, NOW + 300), NOW + 300).pos.x).toBe(4);
  });
});

describe('telling a mouse wheel from a trackpad', () => {
  it('whole clicks and lines are notches, however fast they come', () => {
    expect(isNotch({ deltaY: 120, deltaMode: 0, wheelDeltaY: -120 }, 5)).toBe(true);
    expect(isNotch({ deltaY: -100, deltaMode: 0, wheelDeltaY: 120 }, 5)).toBe(true);
    expect(isNotch({ deltaY: 3, deltaMode: 1 }, 5)).toBe(true);
  });

  it('the small steps of a trackpad are not', () => {
    for (let size = 0; size < 90; size += 0.5) {
      expect(isNotch({ deltaY: size, deltaMode: 0, wheelDeltaY: -3 * size }, 400)).toBe(false);
    }
    expect(isNotch({ deltaY: 131.5, deltaMode: 0, wheelDeltaY: -394 }, 16)).toBe(false);
  });
});
