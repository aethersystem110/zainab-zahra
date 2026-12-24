import { describe, expect, it } from 'vitest';
import { pageAt, pagesOf, type PageData } from '../../plugins/page-list.ts';
import { detail, hers, site, standIn } from './pages.fixture.ts';

const data: PageData = { site, base: '/zainab-zahra/', works: [standIn, detail, hers] };

describe('pagesOf', () => {
  it('has a page for the deck, for every work, for the text about her and for wrong addresses', () => {
    expect(pagesOf(data).map((page) => page.file)).toEqual([
      'index.html',
      'work/tiger-hunt/index.html',
      'work/dark-water/index.html',
      'work/night-garden/index.html',
      'about/index.html',
      '404.html',
    ]);
  });

  it('gives a page the colours of its own work, or of the first one', () => {
    expect(pagesOf(data).map((page) => page.work.slug)).toEqual([
      'tiger-hunt',
      'tiger-hunt',
      'dark-water',
      'night-garden',
      'tiger-hunt',
      'tiger-hunt',
    ]);
  });
});

describe('pageAt', () => {
  it.each([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/work/dark-water/', 'work/dark-water/index.html'],
    ['/work/dark-water', 'work/dark-water/index.html'],
    ['/work/dark-water/index.html', 'work/dark-water/index.html'],
    ['/about/', 'about/index.html'],
    ['/work/', '404.html'],
    ['/work/no-such-painting/', '404.html'],
    ['/work/dark-water/more/', '404.html'],
    ['/abuot/', '404.html'],
  ])('finds the page for %s', (address, file) => {
    expect(pageAt(address, data).file).toBe(file);
  });
});
