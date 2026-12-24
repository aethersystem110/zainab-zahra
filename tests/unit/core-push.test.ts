import { describe, expect, it } from 'vitest';
import { deckAt, tickDeck, type Deck } from '../../src/core/deck.ts';
import { NO_PUSH, pushed, pushOn, type Push } from '../../src/core/push.ts';
import { between, seeded } from './core.fixture.ts';

/** One step a trackpad sends: when, and how many pixels. */
interface Step {
  readonly at: number;
  readonly px: number;
}

interface Hand {
  /** How long the fingers move at full speed, in milliseconds. */
  readonly hold?: number;
  /** How slowly the pad fades after they have left it, in milliseconds. */
  readonly tail?: number;
  /** Steps a second. */
  readonly rate?: number;
}

const FOLIO = 220;
const FRAME = 1000 / 60;

/** The fingers speed up, may go on for a while, and leave the pad, which goes on by itself. */
const flick = (total: number, { hold = 0, tail = 180, rate = 60 }: Hand = {}): readonly Step[] => {
  const gap = 1000 / rate;
  const shares = Array.from({ length: Math.ceil(2600 / gap) }, (_, i) => {
    const t = i * gap;
    return t < 60 ? (t + gap) / 60 : t < 60 + hold ? 1 : Math.exp(-(t - 60 - hold) / tail);
  });
  const whole = shares.reduce((a, b) => a + b, 0);
  return shares
    .map((share, i) => ({ at: i * gap, px: (total * share) / whole }))
    .filter(({ px }) => px >= 0.6)
    .map(({ at, px }) => ({ at, px: Math.max(1, Math.round(px)) }));
};

/** A browser that is busy hands over several steps as one. */
const lumped = (steps: readonly Step[], random: () => number): readonly Step[] =>
  steps.reduce<readonly Step[]>((done, step, i) => {
    const late = done.at(-1);
    return i > 0 && late && random() < 0.15 ? [...done.slice(0, -1), { at: step.at, px: late.px + step.px }] : [...done, step];
  }, []);

/** No hand and no pad is as even as a formula. */
const uneven = (steps: readonly Step[], random: () => number): readonly Step[] =>
  steps.map(({ at, px }) => ({ at: at + between(random, 0, 5), px: Math.max(1, Math.round(px * between(random, 0.88, 1.12))) }));

interface Run {
  readonly deck: Deck;
  readonly speeds: readonly number[];
  readonly places: readonly number[];
  readonly targets: readonly number[];
}

const run = (steps: readonly Step[], start: Deck = deckAt(0)): Run => {
  let [deck, push, next]: [Deck, Push, number] = [start, NO_PUSH, 0];
  const [speeds, places, targets]: [number[], number[], number[]] = [[], [], []];
  const end = steps.at(-1)!.at + 2400;
  for (let now = 0; now < end; now += FRAME) {
    for (; next < steps.length && steps[next]!.at <= now; next += 1) {
      const { at, px } = steps[next]!;
      push = pushOn(push, px, at, deck);
      deck = pushed(deck, push, at);
    }
    deck = tickDeck(deck, now, FRAME / 1000);
    speeds.push(Math.abs(deck.pos.v));
    places.push(deck.pos.x);
    targets.push(deck.target);
  }
  return { deck, speeds, places, targets };
};

/** The deck has nearly stopped, and then goes on for another half folio. */
const setsOffAgain = ({ deck, speeds, places }: Run): boolean => {
  let [top, low, place, again] = [0, Infinity, 0, false];
  speeds.forEach((v, i) => {
    top = Math.max(top, v);
    if (v < 0.5 * top && v < low) [low, place] = [v, places[i]!];
    if (v > 1.5 * Math.max(low, 0.2) && Math.abs(deck.target - place) > 0.5) again = true;
  });
  return again;
};

const HANDS: Readonly<Record<string, Hand>> = {
  'a short flick': { tail: 110 },
  'a flick': {},
  'a flick on a pad that fades slowly': { tail: 330 },
  'a push that ends in a flick': { hold: 200 },
  'a flick on a fast pad': { rate: 120 },
};
const TOTALS = Array.from({ length: 58 }, (_, i) => 60 + i * 20);

describe.each(Object.entries(HANDS))('%s', (_, hand) => {
  const every = (change: (steps: readonly Step[], random: () => number) => readonly Step[] = (steps) => steps) => {
    const random = seeded(31);
    return TOTALS.map((total) => ({ total, result: run(change(flick(total, hand), random)) }));
  };

  it('goes to its folio in one go', () => {
    expect(every().filter(({ result }) => setsOffAgain(result)).map(({ total }) => total)).toEqual([]);
  });

  it('comes to rest on the folio nearest to where the hand has pushed it, and at least on the next one', () => {
    for (const { total, result } of every()) {
      expect(Number.isInteger(result.deck.target)).toBe(true);
      const pushedTo = Math.max(1, total / FOLIO);
      // the deck never runs more than four folios ahead of the eye
      if (pushedTo > 4.5) expect(result.deck.target).toBeGreaterThanOrEqual(4);
      else expect(Math.abs(result.deck.target - pushedTo)).toBeLessThan(0.8);
    }
  });

  it('never has to turn back', () => {
    for (const { result } of every()) expect(Math.max(...result.places) - result.deck.target).toBeLessThan(0.12);
  });

  it('is the same movement backwards', () => {
    const back = (steps: readonly Step[]): readonly Step[] => steps.map(({ at, px }) => ({ at, px: -px }));
    expect(every(back).map(({ result }) => -result.deck.target)).toEqual(every().map(({ result }) => result.deck.target));
  });

  it('is hardly changed by an uneven hand or a browser that is busy', () => {
    const plain = every();
    for (const change of [lumped, uneven]) {
      const changed = every(change);
      const other = changed.filter(({ result }, i) => Math.abs(result.deck.target - plain[i]!.result.deck.target) > 1);
      expect(other).toEqual([]);
      expect(changed.filter(({ result }) => setsOffAgain(result)).length).toBeLessThanOrEqual(3);
    }
  });
});

describe('a push on a trackpad', () => {
  it('does nothing when it is only a touch', () => {
    expect(run(flick(20)).deck.target).toBeCloseTo(0);
  });

  it('is heard when it comes right after another one', () => {
    for (const pause of [0, 40, 90]) {
      const first = flick(300).filter(({ at }) => at < 260);
      const second = flick(260).map(({ at, px }) => ({ at: first.at(-1)!.at + 17 + pause + at, px }));
      const { deck } = run([...first, ...second]);
      expect(deck.target).toBe(2);
    }
  });

  it('is heard at once when it goes the other way', () => {
    const first = flick(600);
    const back = flick(450).map(({ at, px }) => ({ at: 400 + at, px: -px }));
    const { deck } = run([...first.filter(({ at }) => at < 400), ...back]);
    expect(run(first).deck.target - deck.target).toBe(2);
  });

  it('keeps the deck turning for as long as the fingers move, however slowly', () => {
    const random = seeded(8);
    for (const size of [2, 3, 5, 8]) {
      const steps = Array.from({ length: 300 }, (_, i) => ({ at: i * FRAME, px: Math.max(1, Math.round(size * between(random, 0.5, 1.5))) }));
      const far = steps.reduce((sum, { px }) => sum + px, 0) / FOLIO;
      const { deck, targets } = run(steps);
      expect(Math.abs(deck.target - far), `steps of ${size}`).toBeLessThan(1.2);
      const longest = targets.slice(0, 300).reduce(([most, same], target, i) => {
        const now = target === targets[i - 1] ? same + 1 : 0;
        return [Math.max(most, now), now] as const;
      }, [0, 0] as readonly [number, number])[0];
      expect(longest * size, `steps of ${size}`).toBeLessThan(FOLIO);
    }
  });

  it('that began over an opened painting goes on belonging to it', () => {
    const steps = flick(500);
    const seen: Push[] = [];
    steps.reduce((push, { at, px }) => {
      const next = pushOn(push, px, at, deckAt(0));
      seen.push(next);
      return next;
    }, NO_PUSH as Push);
    expect(new Set(seen.map(({ began }) => began)).size).toBe(1);
    const later = pushOn(seen.at(-1)!, 30, steps.at(-1)!.at + 400, deckAt(0));
    expect(later.began).not.toBe(seen[0]!.began);
  });
});
