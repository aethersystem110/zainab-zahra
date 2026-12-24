import { describe, expect, it } from 'vitest';
import { depthLimit, refilter, sequenceOf, slotOf, withoutFarGuests, workAt, type Sequence } from '../../src/core/sequence.ts';
import { seeded, upTo, wholeBetween } from './core.fixture.ts';

const somePart = (n: number, random: () => number): readonly number[] => {
  const part = upTo(n).filter(() => random() < 0.45);
  return part.length > 0 ? part : [wholeBetween(random, 0, n - 1)];
};

/** The works from the turned folio to the last one behind the front. */
const visible = (seq: Sequence, front: number): readonly number[] =>
  upTo(depthLimit(seq) + 2).map((i) => workAt(seq, front - 1 + i));

describe('the endless deck', () => {
  it('goes round without a gap in both directions', () => {
    for (let n = 1; n <= 40; n++) {
      const seq = sequenceOf(upTo(n));
      for (let slot = -90; slot <= 90; slot++) {
        expect(workAt(seq, slot + 1)).toBe((workAt(seq, slot) + 1) % n);
        expect(workAt(seq, slot)).toBe(workAt(seq, slot + n));
      }
    }
  });

  it('refuses to exist without works', () => {
    expect(() => sequenceOf([])).toThrow('at least one work');
  });

  it('finds the nearest slot of a work, from any slot', () => {
    const random = seeded(30);
    for (let run = 0; run < 1500; run++) {
      const n = wholeBetween(random, 1, 40);
      const set = somePart(n, random);
      const seq = sequenceOf(set, wholeBetween(random, -50, 50), wholeBetween(random, 0, set.length - 1));
      const [work, from] = [wholeBetween(random, 0, n - 1), wholeBetween(random, -60, 60)];
      const slot = slotOf(seq, work, from);
      if (!set.includes(work)) expect(slot).toBeNull();
      else {
        expect(workAt(seq, slot!)).toBe(work);
        expect(Math.abs(slot! - from) * 2).toBeLessThanOrEqual(set.length);
      }
    }
  });
});

describe('changing the filter', () => {
  it('keeps the front work in front, or steps to the next one that fits', () => {
    const random = seeded(31);
    for (let run = 0; run < 400; run++) {
      const n = wholeBetween(random, 1, 40);
      let front = wholeBetween(random, -30, 30);
      let seq = sequenceOf(upTo(n), wholeBetween(random, -9, 9), wholeBetween(random, 0, n - 1));
      for (let change = 0; change < 6; change++) {
        const before = workAt(seq, front);
        const set = random() < 0.3 ? upTo(n) : somePart(n, random);
        const next = refilter(seq, set, front);
        const now = workAt(next.seq, next.front);
        expect(set).toContain(now);
        expect(workAt(next.seq, front)).toBe(before);
        const nearest = set.includes(before) ? before : (set.find((w) => w > before) ?? set[0]);
        expect(now).toBe(nearest);
        expect(next.front - front).toBe(set.includes(before) ? 0 : 1);
        seq = next.seq;
        front = next.front + wholeBetween(random, -2, 2);
      }
    }
  });

  it('lets the old front work appear once only when it does not fit', () => {
    const { seq, front } = refilter(sequenceOf(upTo(14)), [1, 5, 9], 7);
    const slots = Array.from({ length: 61 }, (_, i) => i - 30);
    expect(slots.filter((slot) => workAt(seq, slot) === 7)).toEqual([front - 1]);
  });

  it('never shows the same work twice when there are at least three', () => {
    const random = seeded(32);
    for (let run = 0; run < 600; run++) {
      const n = wholeBetween(random, 3, 40);
      const start = sequenceOf(upTo(n), wholeBetween(random, -9, 9), 0);
      const set = somePart(n, random);
      const { seq, front } = refilter(start, set, wholeBetween(random, -30, 30));
      for (const [s, at] of [[start, wholeBetween(random, -30, 30)], [seq, front], [seq, front + 3]] as const) {
        if (s.set.length < 3) continue;
        expect(new Set(visible(s, at)).size).toBe(visible(s, at).length);
      }
    }
  });

  it('leaves every slot that is seen as it is, and rests on a work that fits', () => {
    const random = seeded(33);
    for (let run = 0; run < 900; run++) {
      const n = wholeBetween(random, 1, 40);
      let seq = sequenceOf(upTo(n), wholeBetween(random, -9, 9), 0);
      let rest = wholeBetween(random, -9, 9);
      for (let change = 0; change < 4; change++) {
        // a deck on its way shows a few pages, and where it is going may be one of them or not
        const seen = [...new Set([0, 1, 2].map(() => rest + wholeBetween(random, -4, 1)))];
        const works = seen.map((slot) => workAt(seq, slot));
        const set = somePart(n, random);
        const next = refilter(seq, set, rest, seen);
        expect(seen.map((slot) => workAt(next.seq, slot))).toEqual(works);
        expect(set).toContain(workAt(next.seq, next.front));
        [seq, rest] = [next.seq, next.front + wholeBetween(random, -1, 1)];
      }
    }
  });

  it('finds a work also where guests lie in its place', () => {
    const random = seeded(34);
    for (let run = 0; run < 900; run++) {
      const n = wholeBetween(random, 2, 12);
      const rest = wholeBetween(random, -9, 9);
      const { seq } = refilter(sequenceOf(upTo(n)), somePart(n, random), rest, [rest - 2, rest - 1, rest]);
      for (const work of seq.set) expect(workAt(seq, slotOf(seq, work, rest)!)).toBe(work);
    }
  });

  it('sends guests away when neither they nor their pages can be seen', () => {
    const { seq } = refilter(sequenceOf(upTo(14)), [1, 5, 9], 7, [6, 7]);
    const left = (pos: number, pages: readonly number[] = []): readonly number[] =>
      withoutFarGuests(seq, pos, pages).guests.map((guest) => guest.slot);
    expect([left(7), left(8), left(8, [6]), left(9)]).toEqual([[6, 7], [7], [6, 7], []]);
    // behind the front one only the strip of a folio shows
    expect([left(5.8), left(5.8, [7])]).toEqual([[6], [6, 7]]);
    expect(withoutFarGuests(seq, 7, [])).toBe(seq);
  });

  it('always leaves at least one folio behind the front one, and at most six', () => {
    for (let n = 1; n <= 40; n++) {
      const limit = depthLimit(sequenceOf(upTo(n)));
      expect(limit >= 1 && limit <= 6).toBe(true);
    }
  });
});
