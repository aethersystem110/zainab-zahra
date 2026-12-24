import { describe, expect, it } from 'vitest';
import { deckAt, deckIsStill, goTo, tickDeck, turn, type Deck } from '../../src/core/deck.ts';
import { coveredAt, FLOOD, groundAt, groundIsStill, pageOf, tickGround, type Ground } from '../../src/core/ground.ts';
import { anyStep, between, scrollBy, seeded, wholeBetween } from './core.fixture.ts';

/** Seconds that a whole change of page must take, so that nothing flashes. */
const SHORTEST = 0.36;

interface Moment { readonly t: number; readonly deck: Deck; readonly ground: Ground }
type Hand = (deck: Deck, now: number, frame: number) => Deck;

const watch = (hand: Hand, seconds: number, step: () => number = () => 1 / 60, start = 0): readonly Moment[] => {
  const moments: Moment[] = [{ t: 0, deck: deckAt(start), ground: groundAt(start) }];
  for (let frame = 0; moments.at(-1)!.t < seconds; frame++) {
    const { t, deck, ground } = moments.at(-1)!;
    const dt = step();
    const now = 5000 + (t + dt) * 1000;
    const moved = tickDeck(hand(deck, now, frame), now, dt);
    moments.push({ t: t + dt, deck: moved, ground: tickGround(ground, moved.pos.x, moved.target, dt) });
  }
  return moments;
};

const isTidy = ({ ground: { from, to, f } }: Moment): boolean =>
  Number.isInteger(from) && Number.isInteger(to) && f >= 0 && f <= 1 && (from !== to || f === 0);

const restsInFront = ({ deck, ground }: Moment): boolean =>
  deckIsStill(deck) && groundIsStill(ground, deck.pos.x) && pageOf(ground) === deck.pos.x;

describe('the page on the ground', () => {
  it('ends on the page of the front folio after turns in one direction, however quick', () => {
    const random = seeded(20);
    for (let run = 0; run < 80; run++) {
      const [way, turns, gap] = [random() < 0.5 ? 1 : -1, wholeBetween(random, 1, 12), wholeBetween(random, 1, 14)];
      const hand: Hand = (d, now, i) => (i % gap === 0 && i / gap < turns ? turn(d, way, now) : d);
      const moments = watch(hand, 12, () => anyStep(random), wholeBetween(random, -9, 9));
      expect(moments.every(isTidy)).toBe(true);
      expect(restsInFront(moments.at(-1)!)).toBe(true);
    }
  });

  it('ends there too after a slow hand has gone back and forth', () => {
    const random = seeded(21);
    for (let run = 0; run < 40; run++) {
      const hand: Hand = (d, now, i) => (i < 200 && i % 2 === 0 ? scrollBy(d, between(random, -25, 28), now) : d);
      expect(restsInFront(watch(hand, 9).at(-1)!)).toBe(true);
    }
  });

  it('follows the deck exactly while one folio is turned slowly, forwards and backwards', () => {
    let ground = groundAt(0);
    const way = [...Array.from({ length: 180 }, (_, i) => i / 180), ...Array.from({ length: 181 }, (_, i) => 1 - i / 180)];
    for (const pos of way) {
      // a slow hand is hardly ahead of the deck
      ground = tickGround(ground, pos, pos, 1 / 60);
      const shown = ground.from + (ground.to - ground.from) * ground.f;
      expect(shown).toBeCloseTo(pos, 9);
    }
    expect(pageOf(ground)).toBe(0);
  });

  it('sets out towards the page the deck is going to, even while it still swings the other way', () => {
    expect(tickGround(groundAt(6), 6.2, 4, 1 / 60)).toMatchObject({ from: 6, to: 4 });
    expect(tickGround(groundAt(6), 5.8, 9, 1 / 60)).toMatchObject({ from: 6, to: 9 });
    expect(tickGround(groundAt(6), 6.2, 5, 1 / 60)).toMatchObject({ from: 6, to: 5, f: 0 });
  });

  it('stays where it is while the deck only swings back to its page', () => {
    expect(tickGround(groundAt(6), 6.2, 6, 1 / 60)).toEqual(groundAt(6));
    expect(tickGround({ from: 5, to: 6, f: 1 }, 6.1, 6, 1 / 60)).toEqual(groundAt(6));
  });

  it('ends on the front folio when a visitor turns two folios on and one back', () => {
    const hand: Hand = (d, now, i) => (i === 0 ? turn(turn(d, 1, now), 1, now) : i === 9 ? turn(d, -1, now) : d);
    const { deck, ground } = watch(hand, 6).at(-1)!;
    expect(deck.pos.x).toBe(1);
    expect([pageOf(ground), groundIsStill(ground, 1)]).toEqual([1, true]);
  });

  // the same fault, found by any quick change of mind
  it('ends on the front folio after any mixture of clicks', () => {
    const random = seeded(22);
    for (let run = 0; run < 60; run++) {
      const hand: Hand = (d, now, i) => {
        if (i > 120 || random() > 0.12) return d;
        return random() < 0.7 ? turn(d, random() < 0.5 ? 1 : -1, now) : goTo(d, wholeBetween(random, -4, 4));
      };
      expect(restsInFront(watch(hand, 10).at(-1)!)).toBe(true);
    }
  });
});

describe('protection from flashing', () => {
  it('no page is shown for less than its shortest time while the deck races', () => {
    const random = seeded(23);
    for (let run = 0; run < 60; run++) {
      const way = random() < 0.5 ? 1 : -1;
      const every = wholeBetween(random, 1, 5);
      const moments = watch((d, now, i) => (i % every === 0 ? turn(d, way, now) : d), 5, () => anyStep(random));
      const changes = moments.filter((m, i) => i > 0 && pageOf(m.ground) !== pageOf(moments[i - 1]!.ground));
      expect(changes.length).toBeGreaterThan(3);
      // a change is seen at the first frame after it, so one frame of 60 ms may be missing
      changes.slice(1).forEach((m, i) => expect(m.t - changes[i]!.t).toBeGreaterThan(SHORTEST - 0.061));
    }
  });

  it('racing skips pages instead of showing them all', () => {
    const moments = watch((d, now, i) => (i < 60 ? turn(d, 1, now) : d), 6);
    const pages = new Set(moments.map((m) => pageOf(m.ground)));
    expect(pages.size).toBeLessThan(moments.at(-1)!.deck.pos.x * 0.7);
  });

  it('colours never jump: a new change begins only when the last one is complete, and none is too fast', () => {
    const random = seeded(24);
    for (let run = 0; run < 60; run++) {
      const hand: Hand = (d, now) => {
        const luck = random();
        if (luck < 0.1) return turn(d, random() < 0.5 ? 1 : -1, now);
        return luck < 0.3 ? scrollBy(d, between(random, -240, 240), now) : d;
      };
      const moments = watch(hand, 4, () => anyStep(random));
      moments.slice(1).forEach((m, i) => {
        const [was, is, dt] = [moments[i]!.ground, m.ground, m.t - moments[i]!.t];
        const same = was.from === is.from && was.to === is.to;
        const shown = was.f >= 1 ? was.to : was.from;
        if (!same) expect((was.f === 0 || was.f === 1) && is.from === shown).toBe(true);
        expect(Math.abs(is.f - (same ? was.f : 0))).toBeLessThanOrEqual(dt / SHORTEST + 1e-9);
      });
      expect(moments.every(isTidy)).toBe(true);
    }
  });
});

describe('the strokes of a new page', () => {
  it('cover a place the later the farther it lies from the painting, and the whole window before the end', () => {
    const diagonal = 1700;
    const when = Array.from({ length: 60 }, (_, i) => coveredAt(i * 20, diagonal));
    when.forEach((f, i) => i > 0 && expect(f).toBeGreaterThanOrEqual(when[i - 1]!));
    expect(when[0]).toBeGreaterThan(0.1);
    expect(FLOOD.spread + FLOOD.scatter + FLOOD.landing).toBeLessThan(1);
    expect(when.at(-1)).toBeLessThan(0.8);
  });

  it('decide to which page a place belongs', () => {
    const ground: Ground = { from: 3, to: 4, f: 0.3 };
    expect([pageOf(ground, 0.2), pageOf(ground, 0.4), pageOf(ground)]).toEqual([4, 3, 3]);
  });
});
