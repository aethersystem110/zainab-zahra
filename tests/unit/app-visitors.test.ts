import { expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { badNumber, pick, seeded, TIME_STEPS, Visitor, wander, WINDOWS, worksOf } from './app.fixture.ts';

const strayVisitor = (random: () => number, count = 2 + Math.floor(random() * 39)): Visitor =>
  new Visitor({
    count,
    window: pick(random, WINDOWS),
    calm: random() < 0.25,
    every: pick(random, TIME_STEPS),
    withIntro: random() < 0.3,
    mode: pick(random, ['deck', 'deck', 'work', 'about'] as const),
    work: Math.floor(random() * count),
  });

const within = (x: number, low: number, high: number): boolean => x >= low - 1e-9 && x <= high + 1e-9;

/** Everything in this state that cannot be true at the same time. */
const contradictions = (v: Visitor): readonly string[] => {
  const s = v.state;
  const front = act.workInFront(s);
  const { folios, scene } = v;
  const rules: readonly (readonly [string, boolean])[] = [
    ['a front slot is a whole number', Number.isInteger(act.frontSlot(s))],
    ['springs stay between their two ends', [s.open, s.turned, s.squared, s.life].every((p) => within(p.x, 0, 1))],
    ['real size belongs to an opened painting', !s.lifeSize || s.mode === 'work'],
    ['only an opened painting is enlarged', s.mode === 'work' || s.viewTarget.zoom === 1],
    ['nothing is enlarged beyond its scan', within(s.viewTarget.zoom, 1, act.boundsOf(s).max)],
    ['a painting is never pushed further than it goes', within(s.away, 0, 1)],
    ['the front work fits the filter or stayed from the last one',
      s.nextFilter !== null || s.filter === 'all' || front.kind === s.filter || s.sequence.guests.length > 0],
    ['there is always a folio to see', folios.some((f) => f.alpha > 0)],
    ['folios are listed from back to front', folios.every((f, i) => i === 0 || f.slot < folios[i - 1]!.slot)],
    ['shares stay shares', folios.every((f) => [f.alpha, f.paperAlpha, f.visible, f.turned].every((x) => within(x, 0, 1)))],
    ['a change of page is between none and all', within(scene.f, 0, 1)],
    ['strokes are between broad and exact', scene.folios.every((f) => within(f.detail, 0, 5))],
    ['the full scan is mixed in by a share', within(s.scan, 0, 1)],
  ];
  const numbers = [badNumber(s, 'state'), badNumber(folios, 'folios'), badNumber(scene, 'scene')];
  return [...rules.filter(([, holds]) => !holds).map(([rule]) => rule), ...numbers.filter((n) => n !== null)];
};

test('random visitors never reach a state that contradicts itself', () => {
  for (let seed = 1; seed <= 160; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    const deeds: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      deeds.push(wander(v, random));
      expect(contradictions(v), `seed ${seed} after ${deeds.slice(-6).join(', ')}`).toEqual([]);
    }
  }
});

test('a deck of a single work survives random visitors too', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random, 1);
    for (let i = 0; i < 40; i += 1) {
      const deed = wander(v, random, ['pickFilter']);
      expect(contradictions(v), `seed ${seed} after ${deed}`).toEqual([]);
      expect(v.front).toBe(0);
    }
  }
});

test('what the address says never changes by itself, only through the visitor', () => {
  for (let seed = 200; seed < 320; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    for (let i = 0; i < 12; i += 1) {
      const deed = wander(v, random, ['pickFilter']);
      const said = [v.state.mode, v.front];
      v.frames(20);
      expect([v.state.mode, v.front], `seed ${seed} after ${deed}`).toEqual(said);
    }
  }
});

test('no action changes the state it was given', () => {
  const freeze = <T>(value: T): T => {
    if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.values(value).forEach(freeze);
    }
    return value;
  };
  for (let seed = 1; seed <= 20; seed += 1) {
    const random = seeded(seed);
    const v = strayVisitor(random);
    for (let i = 0; i < 30; i += 1) {
      freeze(v.state);
      const levels = JSON.stringify([...v.state.detail]);
      const { detail } = v.state;
      expect(() => wander(v, random)).not.toThrow();
      expect(JSON.stringify([...detail])).toBe(levels);
    }
  }
});

test('the works in the deck can be any number from 1 to 40', () => {
  for (let count = 1; count <= 40; count += 1) {
    const v = new Visitor({ works: worksOf(count), work: count - 1 });
    expect(v.front).toBe(count - 1);
    for (const by of [1, 1, -1, -1, -1]) v.doesNow((s, now) => act.step(s, by, now)).settle();
    expect(v.front).toBe((count * 3 - 2) % count);
    expect(contradictions(v)).toEqual([]);
  }
});
