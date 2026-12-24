import { expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { wishesOf } from '../../src/app/wishes.ts';
import { pick, seeded, Visitor, wander, WINDOWS } from './app.fixture.ts';

test('wishes begin with the front work and hold no duplicates, for any number of works', () => {
  for (let count = 1; count <= 40; count += 1) {
    const random = seeded(count);
    const v = new Visitor({ count, window: pick(random, WINDOWS) });
    for (let i = 0; i < 12; i += 1) {
      wander(v, random, count === 1 ? ['pickFilter'] : []);
      const wishes = wishesOf(v.state);
      const names = wishes.map((w) => `${w.part} ${w.work}`);
      expect(new Set(names).size).toBe(names.length);
      expect(wishes.every((w) => w.work >= 0 && w.work < count)).toBe(true);
      const { work } = wishes[0]!;
      const own = wishes.filter((w) => w.work === work).map((w) => w.part);
      expect(own).toEqual(v.state.mode === 'work' ? ['card', 'full', 'letters'] : ['card', 'letters', ...(v.state.lensOn ? ['full'] : [])]);
      expect(wishes.filter((w) => w.turn === 0).every((w) => w.work === work)).toBe(true);
    }
    v.doesNow((s, now) => act.letGo(s, 0, now)).waits(3);
    expect(wishesOf(v.state)[0]).toEqual({ work: v.front, part: 'card', turn: 0 });
  }
});

test('every folio that can be seen at rest has its picture wished for', () => {
  for (const count of [1, 2, 5, 12]) {
    const v = new Visitor({ count });
    const cards = wishesOf(v.state).filter((w) => w.part === 'card').map((w) => w.work);
    for (const folio of v.folios.filter((f) => f.alpha > 0)) expect(cards).toContain(folio.work);
  }
});

test('the full scan is only asked for when somebody looks closely, and then for the front work alone', () => {
  const v = new Visitor({ work: 4 });
  const scans = () => wishesOf(v.state).filter((w) => w.part === 'full').map((w) => w.work);
  expect(scans()).toEqual([]);
  v.does(act.openFront).settle();
  expect(scans()).toEqual([4]);
  expect(wishesOf(v.state)[1]!.part).toBe('full');
  v.does(act.close).settle();
  expect(scans()).toEqual([]);
  expect(v.does((s) => ({ ...s, lensOn: true })) && scans()).toEqual([4]);
});

test('a scan that holds no more than the card is not asked for', () => {
  const v = new Visitor({ work: 4, mode: 'work' });
  const works = v.state.works.map((w) => ({ ...w, fullPixels: w.cardPixels }));
  v.does((s) => ({ ...s, works }));
  expect(wishesOf(v.state).filter((w) => w.part === 'full')).toEqual([]);
});

test('the scan of an opened painting comes before what is not large there, and the next painting beside it', () => {
  const v = new Visitor({ work: 4, mode: 'work' });
  expect(wishesOf(v.state).slice(0, 4)).toEqual([
    { work: 4, part: 'card', turn: 0 }, { work: 4, part: 'full', turn: 1 }, { work: 5, part: 'card', turn: 1 },
    { work: 4, part: 'letters', turn: 2 },
  ]);
});
