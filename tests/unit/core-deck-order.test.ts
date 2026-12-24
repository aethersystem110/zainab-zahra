import { describe, expect, it } from 'vitest';
import { deckAt, depthOf, drag, goTo, hold, release, restOf, scrollBy, tickDeck, turn, type Deck } from '../../src/core/deck.ts';
import { anyStep, between, seeded, wholeBetween } from './core.fixture.ts';

/** What one hand can do between two frames. */
const input = (d: Deck, now: number, random: () => number): Deck => {
  const kind = wholeBetween(random, 0, 11);
  if (kind === 0) return turn(d, random() < 0.5 ? 1 : -1, now);
  if (kind === 1 && !d.held) return goTo(d, restOf(d) + wholeBetween(random, -3, 5));
  if (kind === 2) return hold(d, now);
  if (kind < 6) return d.held ? drag(d, d.target + between(random, -0.5, 0.5), now) : scrollBy(d, between(random, -240, 240), now);
  return kind === 6 && d.held ? release(d, between(random, -12, 12), now) : d;
};

describe('how deep each folio lies', () => {
  it('at rest is its whole distance from the front', () => {
    for (let front = -9; front <= 9; front++) {
      for (let slot = front - 2; slot <= front + 8; slot++) {
        expect(depthOf(deckAt(front), slot) - (slot - front)).toBe(0);
      }
    }
  });

  it('keeps the order of the folios, however the deck is pushed about', () => {
    const random = seeded(13);
    for (let run = 0; run < 80; run++) {
      let d = deckAt(wholeBetween(random, -9, 9));
      let now = 5000;
      for (let i = 0; i < 150; i++) {
        const dt = anyStep(random);
        now += dt * 1000;
        d = tickDeck(input(d, now, random), now, dt);
        const k = Math.floor(d.pos.x);
        const depths = Array.from({ length: 9 }, (_, n) => depthOf(d, k - 1 + n));
        depths.slice(1).forEach((depth, n) => expect(depth).toBeGreaterThan(depths[n]!));
      }
    }
  });

  it('changes smoothly as a slot passes the front', () => {
    const base = turn(deckAt(0), 1, 5000);
    let d = base;
    for (let i = 0; i < 120; i++) {
      d = tickDeck(d, 5000 + i * 8, 0.008);
      const near = [-0.001, 0, 0.001].map((e) => depthOf(d, d.pos.x + e));
      expect(Math.max(...near) - Math.min(...near)).toBeLessThan(0.01);
    }
  });

  it('lets the folios behind follow one after the other', () => {
    let d = turn(deckAt(0), 1, 5000);
    for (let i = 0; i < 6; i++) d = tickDeck(d, 5000 + i * 16, 0.016);
    const chain = [d.pos.x, ...d.tails];
    chain.slice(1).forEach((x, i) => expect(x).toBeLessThanOrEqual(chain[i]!));
    expect(d.tails.at(-1)!).toBeLessThan(d.pos.x);
  });
});
