import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as act from '../../src/app/actions.ts';
import type { Machine } from '../../src/app/machine.ts';
import type { AppState } from '../../src/app/state.ts';
import type { Site } from '../../src/core/types.ts';
import { createRouter, type Router } from '../../src/router.ts';
import { Visitor } from './app.fixture.ts';

const SITE = { name: 'Zainab Zahra', nameUrdu: 'زینب زہرا' } as Site;

/** A tab with its history, as far as the router uses one. */
class Tab {
  entries: readonly { readonly path: string; readonly state: unknown }[];
  at = 1;
  readonly window = new EventTarget();
  readonly document = { title: '' };

  constructor(address: string) {
    this.entries = [{ path: 'another site', state: null }, { path: address, state: null }];
  }

  get path(): string {
    return this.entries[this.at]!.path;
  }

  go(by: number): void {
    this.at += by;
    this.window.dispatchEvent(new Event('popstate'));
  }

  history() {
    const tab = this;
    return {
      get state() { return tab.entries[tab.at]!.state; },
      back: () => tab.go(-1),
      pushState: (state: unknown, _: string, path: string) => {
        tab.entries = [...tab.entries.slice(0, tab.at + 1), { path, state }];
        tab.at += 1;
      },
      replaceState: (state: unknown, _: string, path: string) => {
        tab.entries = tab.entries.map((entry, i) => (i === tab.at ? { path, state } : entry));
      },
    };
  }
}

interface Visit {
  readonly v: Visitor;
  readonly tab: Tab;
  readonly does: (change: (state: AppState) => AppState) => void;
}

const visit = (base: string, at = '', start: ConstructorParameters<typeof Visitor>[0] = {}): Visit => {
  const tab = new Tab(base + at);
  vi.stubGlobal('location', { get pathname() { return tab.path; } });
  vi.stubGlobal('history', tab.history());
  vi.stubGlobal('document', tab.document);
  vi.stubGlobal('addEventListener', tab.window.addEventListener.bind(tab.window));
  const v = new Visitor(start);
  let router: Router | null = null;
  const does = (change: (state: AppState) => AppState): void => {
    v.does(change).frames(3);
    router?.follow(v.state);
  };
  const machine = { state: () => v.state, send: (change) => does(change) } as Partial<Machine> as Machine;
  router = createRouter(machine, SITE, base);
  return { v, tab, does };
};

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

const next = (s: AppState): AppState => act.step({ ...s, open: { x: 1, v: 0 } }, 1, 5000);

describe.each(['/', '/zainab-zahra/', '/work/', '/about/'])('the address of a site at %s', (base) => {
  test('follows what is open, and Close and Back both lead to the deck', () => {
    for (const leave of [(x: Visit) => x.does(act.close), (x: Visit) => x.tab.go(-1)]) {
      const x = visit(base);
      x.does(act.openFront);
      expect([x.tab.path, x.tab.entries.length]).toEqual([`${base}work/work-0/`, 3]);
      leave(x);
      expect([x.tab.path, x.tab.at, x.v.state.mode]).toEqual([base, 1, 'deck']);
    }
  });

  test('takes one step for everything that is opened one after the other', () => {
    const x = visit(base);
    x.does(act.showAbout);
    x.does((s) => act.openFront(act.goToWork(s, 4)));
    x.does(next);
    x.does(act.showAbout);
    x.does((s) => act.openFront(act.goToWork(s, 2)));
    expect([x.tab.path, x.tab.at]).toEqual([`${base}work/work-2/`, 2]);
    x.does(act.close);
    expect([x.tab.path, x.tab.at, x.v.state.mode]).toEqual([base, 1, 'deck']);
  });

  test('of a painting that was linked becomes that of the deck when it is closed, and Back leaves', () => {
    const x = visit(base, 'work/work-5/', { mode: 'work', work: 5 });
    x.does(next);
    expect([x.tab.path, x.tab.entries.length]).toEqual([`${base}work/work-6/`, 2]);
    x.does(act.close);
    expect([x.tab.path, x.tab.at, x.tab.entries.length]).toEqual([base, 1, 2]);
  });

  test('goes forward to the painting again, wherever the deck is by then', () => {
    const x = visit(base);
    x.does(act.openFront);
    x.tab.go(-1);
    x.v.settle();
    x.does((s) => act.goToWork(s, 5));
    x.v.settle();
    x.tab.go(1);
    x.v.settle();
    expect([x.v.state.mode, x.v.front, x.tab.path]).toEqual(['work', 0, `${base}work/work-0/`]);
  });
});

test('the tab is named after what is open', () => {
  const x = visit('/');
  x.does(act.openFront);
  expect(x.tab.document.title).toContain('Work 0');
  x.does(act.showAbout);
  expect(x.tab.document.title).toBe('About Zainab Zahra');
  x.tab.go(-1);
  expect(x.tab.document.title).toBe('Zainab Zahra زینب زہرا');
});
