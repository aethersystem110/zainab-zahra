import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { filtersFor } from '../../src/app/state.ts';
import { seenOf } from '../../src/core/ground.ts';
import { workAt } from '../../src/core/sequence.ts';
import { between, FILTERS, pick, seeded, Visitor, worksOf } from './app.fixture.ts';

const kindInFront = (v: Visitor): string | undefined => act.workInFront(v.state).kind;

describe('a filter', () => {
  test('puts a work of its kind in front and turns through each of them once', () => {
    for (const filter of ['miniature', 'abstract'] as const) {
      for (let work = 0; work < 9; work += 1) {
        const v = new Visitor({ count: 9, work });
        v.does((s) => act.pickFilter(s, filter)).settle();
        const wanted = v.state.works.flatMap((w, i) => (w.kind === filter ? [i] : []));
        const seen = wanted.map(() => {
          const { front } = v;
          v.doesNow((s, now) => act.step(s, 1, now)).settle();
          return front;
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(wanted);
        expect(v.front).toBe(seen[0]);
      }
    }
  });

  test('is no choice while nobody has said which painting is what', () => {
    const works = worksOf(4).map(({ kind: _kind, ...work }) => work);
    expect(filtersFor(works)).toEqual([]);
    expect(filtersFor([...works, ...worksOf(3)])).toEqual(['all', 'miniature', 'abstract']);
  });

  test('keeps the work in front when it belongs to it', () => {
    const v = new Visitor({ work: 3 });
    v.does((s) => act.pickFilter(s, 'miniature')).settle();
    expect(v.front).toBe(3);
    v.does((s) => act.pickFilter(s, 'all')).settle();
    expect(v.front).toBe(3);
  });

  test('the last one picked wins, however fast they are picked', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed);
      const v = new Visitor({ work: seed % 12 });
      let last: (typeof FILTERS)[number] = 'all';
      for (let i = 0; i < 5; i += 1) {
        last = pick(random, FILTERS);
        v.does((s) => act.pickFilter(s, last)).frames(Math.floor(random() * 12));
      }
      expect(v.settle()).toBeLessThan(6);
      expect([v.state.filter, v.state.nextFilter, v.state.squared.x], `seed ${seed}`).toEqual([last, null, 0]);
      if (last !== 'all') expect(kindInFront(v), `seed ${seed}`).toBe(last);
    }
  });

  test('picked beside an opened painting or the text about her leads back to the deck', () => {
    for (const mode of ['work', 'about'] as const) {
      for (const filter of FILTERS) {
        const v = new Visitor({ mode });
        v.does((s) => act.pickFilter(s, filter)).settle();
        expect([v.state.mode, v.state.filter, v.state.open.x, v.state.turned.x]).toEqual(['deck', filter, 0, 0]);
      }
    }
  });
  test('a painting opened right after a filter was picked stays the one that is open', () => {
    const v = new Visitor();
    v.does((s) => act.pickFilter(s, 'abstract')).frame().does(act.openFront);
    const named = v.front;
    v.settle();
    expect(v.front).toBe(named);
  });
  test('for which there is no work yet does not stop the site', () => {
    const v = new Visitor({ works: worksOf(4, () => 'miniature') });
    v.does((s) => act.pickFilter(s, 'abstract')).waits(1);
    expect(act.workInFront(v.state)).toBeDefined();
  });
});

describe('going to a work by its address', () => {
  test('puts exactly that work in front, at once and for good, whatever the filter says', () => {
    for (const [filter, start] of [['all', 7], ['miniature', 6], ['abstract', 7]] as const) {
      for (let work = 0; work < 15; work += 1) {
        for (const mode of ['deck', 'work'] as const) {
          const v = new Visitor({ count: 15, work: start });
          v.does((s) => act.pickFilter(s, filter)).settle();
          if (mode === 'work') v.does(act.openFront).settle();
          v.does((s) => act.goToWork(s, work));
          expect(v.front).toBe(work);
          expect(v.settle()).toBeLessThan(6);
          expect([v.front, v.state.mode]).toEqual([work, mode]);
        }
      }
    }
  });
  test('works too when the last filter left its work in the deck', () => {
    const v = new Visitor({ count: 15, work: 7 });
    v.does((s) => act.pickFilter(s, 'miniature')).settle();
    expect(v.front).toBe(8);
    v.does((s) => act.goToWork(s, 6));
    expect(v.front).toBe(6);
  });

  test('keeps the filter when the work belongs to it, and shows all works when it does not', () => {
    const v = new Visitor();
    v.does((s) => act.pickFilter(s, 'miniature')).settle();
    expect(v.does((s) => act.goToWork(s, 9)).state.filter).toBe('miniature');
    expect(v.does((s) => act.goToWork(s, 4)).state.filter).toBe('all');
  });

  test('of the work that is already in front changes nothing', () => {
    const v = new Visitor({ work: 5 });
    expect(act.goToWork(v.state, 5)).toBe(v.state);
  });
});

describe('the choices in the menu', () => {
  test('are all paintings and each kind, when there are both kinds', () => {
    expect(filtersFor(worksOf(5))).toEqual(['all', 'miniature', 'abstract']);
  });

  test('are none when every painting is of one kind, because each would show the same', () => {
    for (const kind of ['miniature', 'abstract'] as const) {
      expect(filtersFor(worksOf(1, () => kind))).toEqual([]);
      expect(filtersFor(worksOf(6, () => kind))).toEqual([]);
    }
  });
});

describe('a filter picked while the deck is on its way', () => {
  /** The works whose pages can be seen on the ground, by slot. */
  const pagesOf = (v: Visitor): ReadonlyMap<number, number> =>
    new Map(seenOf(v.state.ground).map((slot) => [slot, workAt(v.state.sequence, slot)]));

  /** Fails as soon as a page that lies on the ground becomes the page of another work. */
  const watchPages = (v: Visitor, name: string): void => {
    let before = pagesOf(v);
    v.onFrame = () => {
      const now = pagesOf(v);
      for (const [slot, work] of now) if (before.has(slot)) expect(before.get(slot), `${name}, slot ${slot}`).toBe(work);
      before = now;
    };
  };

  test('takes effect before the deck turns, so the next folios are of its kind', () => {
    for (const wait of [0, 60, 150, 220]) {
      const v = new Visitor({ work: 2 });
      watchPages(v, `${wait} ms`);
      v.does((s) => act.pickFilter(s, 'abstract')).waits(wait / 1000).clicks(1).clicks(1);
      expect([v.state.filter, v.state.nextFilter]).toEqual(['abstract', null]);
      v.settle();
      expect(kindInFront(v)).toBe('abstract');
    }
  });

  test('never repaints a page that can be seen, whatever comes after what', () => {
    for (let seed = 1; seed <= 150; seed += 1) {
      const random = seeded(seed);
      const v = new Visitor({ count: 14, work: seed % 14 });
      watchPages(v, `seed ${seed}`);
      let last: (typeof FILTERS)[number] = 'all';
      for (let i = 0; i < 9; i += 1) {
        const luck = random();
        if (luck < 0.45) {
          last = pick(random, FILTERS);
          v.does((s) => act.pickFilter(s, last));
        } else if (luck < 0.55) {
          v.does((s) => act.goToWork(s, Math.floor(random() * 14)));
          last = v.state.nextFilter ?? v.state.filter;
        } else v.clicks(random() < 0.7 ? 1 : -1);
        v.waits(between(random, 0, 0.35));
      }
      expect(v.settle()).toBeLessThan(6);
      expect([v.state.filter, v.state.nextFilter], `seed ${seed}`).toEqual([last, null]);
    }
  });
});
