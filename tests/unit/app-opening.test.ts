import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { between, seeded, TIME_STEPS, Visitor, WINDOWS } from './app.fixture.ts';

const push = (v: Visitor, factor: number): Visitor =>
  v.does((s) => act.zoom(s, factor, s.frame.vw / 2, s.frame.vh / 2));

describe('opening', () => {
  test('a painting opened while the deck still moves is the one that comes to rest in front', () => {
    for (const every of TIME_STEPS) {
      for (const [by, frames] of [[1, 0], [1, 4], [-1, 9], [2, 2], [3, 12], [-3, 1]] as const) {
        const v = new Visitor({ every });
        const resting = new Visitor({ every });
        for (const each of [v, resting]) each.doesNow((s, now) => act.step(s, by, now)).frames(frames);
        resting.settle();
        v.does(act.openFront);
        const named = v.front;
        expect(v.settle()).toBeLessThan(6);
        expect([v.state.mode, v.state.open.x, named, v.front]).toEqual(['work', 1, resting.front, resting.front]);
      }
    }
  });

  test('closing leads back to the same work, at whatever moment it happens', () => {
    for (let frames = 0; frames < 90; frames += 3) {
      const v = new Visitor({ work: 5 });
      v.does(act.openFront).frames(frames).does(act.close);
      expect([v.state.mode, v.front]).toEqual(['deck', 5]);
      v.settle();
      expect([v.state.open.x, v.front, v.state.deck.pos.x]).toEqual([0, 5, 5]);
    }
  });

  test('stepping while opened shows the next work opened, onwards and back round the deck', () => {
    for (const count of [1, 2, 3, 12]) {
      const v = new Visitor({ mode: 'work', count });
      for (let i = 1; i <= count + 2; i += 1) {
        v.doesNow((s, now) => act.step(s, 1, now)).settle();
        expect([v.state.mode, v.state.open.x, v.front]).toEqual(['work', 1, i % count]);
      }
      for (let i = count + 1; i >= -2; i -= 1) {
        v.doesNow((s, now) => act.step(s, -1, now)).settle();
        expect([v.state.mode, v.state.open.x, v.front]).toEqual(['work', 1, (i + count * 2) % count]);
      }
    }
  });

  test('opening twice or closing twice is the same as once', () => {
    const v = new Visitor();
    v.does(act.openFront).does(act.openFront).settle();
    expect([v.state.mode, v.state.open.x, v.front]).toEqual(['work', 1, 0]);
    v.does(act.close);
    expect(act.close(v.state)).toBe(v.state);
  });
});

describe('the text about her', () => {
  test('can be left at any moment and leads back to the work that was in front', () => {
    for (const mode of ['deck', 'work'] as const) {
      for (let frames = 0; frames < 90; frames += 7) {
        const v = new Visitor({ mode, work: 4 });
        v.does(act.showAbout).frames(frames).does(act.close).settle();
        expect([v.state.mode, v.state.turned.x, v.state.open.x, v.front]).toEqual(['deck', 0, 0, 4]);
      }
    }
  });

  test('can be left when the site was opened on it', () => {
    const v = new Visitor({ mode: 'about' });
    expect(v.state.turned.x).toBe(1);
    v.does(act.close).settle();
    expect([v.state.mode, v.state.turned.x]).toEqual(['deck', 0]);
  });

  test('stays where it is while the deck is asked to turn', () => {
    const v = new Visitor({ mode: 'about', work: 2 });
    v.doesNow((s, now) => act.step(s, 1, now));
    v.scrolls(30).clicks(2);
    v.doesNow(act.grab).doesNow((s, now) => act.pull(s, 9, now)).does((s) => act.bringForward(s, 4));
    v.settle();
    expect([v.state.mode, v.front]).toEqual(['about', 2]);
  });
});

describe('pushing an opened painting away', () => {
  test('a little springs back, whatever the window and the frame rate', () => {
    for (const window of WINDOWS) {
      for (const every of TIME_STEPS) {
        const v = push(new Visitor({ mode: 'work', window, every, work: 3 }), 0.6);
        v.frames(2);
        expect(v.state.open.x).toBeLessThan(1);
        expect(v.settle()).toBeLessThan(4);
        expect([v.state.mode, v.state.open.x, v.state.away, v.front]).toEqual(['work', 1, 0, 3]);
      }
    }
  });

  test('further closes it, once, and on the same work', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = seeded(seed);
      const v = new Visitor({ mode: 'work', work: 6 });
      let closed = 0;
      for (let i = 0; i < 60; i += 1) {
        const was = v.state.mode;
        push(v, between(random, 0.7, 0.95)).frame();
        if (was === 'work' && v.state.mode === 'deck') closed += 1;
      }
      v.settle();
      expect([closed, v.state.mode, v.state.away, v.front], `seed ${seed}`).toEqual([1, 'deck', 0, 6]);
    }
  });

  test('coming closer again forgets the push', () => {
    const v = push(push(new Visitor({ mode: 'work' }), 0.5), 1.5);
    expect(v.state.away).toBe(0);
    push(push(v, 0.6), 0.6).settle();
    expect(v.state.mode).toBe('work');
  });

  test('the rest of the same push does not turn the deck, however long it goes on', () => {
    const v = new Visitor({ mode: 'work', work: 6 });
    while (v.state.mode === 'work') v.scrolls(40).frame();
    for (let i = 0; i < 90; i += 1) v.scrolls(Math.max(1, 40 * 0.96 ** i)).frame();
    v.settle();
    expect(v.front).toBe(6);
    for (let i = 0; i < 12; i += 1) v.scrolls(20).frame();
    v.settle();
    expect(v.front).toBeGreaterThan(6);
  });

  test('nor do the last clicks of a wheel', () => {
    const v = new Visitor({ mode: 'work', work: 6 });
    while (v.state.mode === 'work') v.clicks(1).frames(4);
    for (let i = 0; i < 4; i += 1) v.clicks(1).frames(4);
    v.settle();
    expect(v.front).toBe(6);
    v.clicks(1).settle();
    expect(v.front).toBe(7);
  });

  test('does not happen by the rest of a push that has turned the deck before', () => {
    const v = new Visitor({ work: 3 });
    for (let i = 0; i < 14; i += 1) v.scrolls(30 * 0.9 ** i).frame();
    v.does(act.openFront);
    for (let i = 0; i < 60; i += 1) v.scrolls(Math.max(1, 7 * 0.95 ** i)).frame();
    v.settle();
    expect([v.state.mode, v.state.away, v.state.view.zoom]).toEqual(['work', 0, 1]);
  });
});
