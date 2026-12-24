import { describe, expect, it } from 'vitest';
import { parseRoute, pathOf, type Route } from '../../src/core/routes.ts';
import { seeded, wholeBetween } from './core.fixture.ts';

const BASES = ['/', '/zainab-zahra/', '/a/b/'];
const SLUGS = ['tiger-hunt', 'about', 'work', 'a', 'untitled-3', 'no-1-of-7'];
const ROUTES: readonly Route[] = [
  { view: 'deck' },
  { view: 'about' },
  ...SLUGS.map((slug) => ({ view: 'work', slug }) as const),
];

describe.each(BASES)('addresses below %s', (base) => {
  it('survive a round trip, with and without index.html or the last slash', () => {
    for (const route of ROUTES) {
      const path = pathOf(route, base);
      expect(path.startsWith(base) && path.endsWith('/')).toBe(true);
      expect(parseRoute(path, base)).toEqual(route);
      expect(parseRoute(`${path}index.html`, base)).toEqual(route);
      expect(parseRoute(path.slice(0, -1), base)).toEqual(route);
    }
  });

  it.each(['work', 'work/', 'work/a/b', 'about/me', 'shop', 'About', 'work/index.html', '%', '%E0%A4%A', '..', 'index.htm'])(
    'give null for %j',
    (rest) => {
      expect(parseRoute(base + rest, base)).toBeNull();
    },
  );

  it('never throw and never give an empty slug, whatever is typed', () => {
    const random = seeded(4);
    const signs = ['/', '//', 'work', 'about', '.', '%', '?', '#', ' ', 'index.html', 'é', 'زہرا', '\\', '-', 'x'];
    for (let i = 0; i < 3000; i++) {
      const path = Array.from({ length: wholeBetween(random, 0, 7) }, () => signs[wholeBetween(random, 0, signs.length - 1)]).join('');
      const route = parseRoute((i % 2 ? base : '') + path, base);
      if (route?.view === 'work') expect(route.slug).not.toBe('');
    }
  });
});

describe('addresses outside the site', () => {
  it.each(['', '/', '/zainab', '/zainab-zahraabout/', '/other/work/tiger-hunt/', 'zainab-zahra/'])('give null for %j', (path) => {
    expect(parseRoute(path, '/zainab-zahra/')).toBeNull();
  });

  // index.html is cut off even when it is only the end of a longer name
  it('an address that only ends in index.html is not a page of the site', () => {
    expect(parseRoute('/zainab-zahra/aboutindex.html', '/zainab-zahra/')).toBeNull();
  });
});
