import { describe, expect, it } from 'vitest';
import { pageAddress } from '../../plugins/serve.ts';

const PAGE = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };

describe('which requests are answered with a page', () => {
  it.each([
    ['/', '/'],
    ['/work/tiger-hunt/', '/work/tiger-hunt/'],
    ['/work/tiger-hunt/?plain', '/work/tiger-hunt/'],
    ['/about', '/about'],
    ['/index.html', '/index.html'],
    ['/no-such-page/', '/no-such-page/'],
  ])('%s is a page', (url, address) => {
    expect(pageAddress({ method: 'GET', url, headers: PAGE })).toBe(address);
  });

  it('answers a program that only asks for the head, or does not say what it accepts', () => {
    expect(pageAddress({ method: 'HEAD', url: '/about/', headers: PAGE })).toBe('/about/');
    expect(pageAddress({ method: 'GET', url: '/about/', headers: {} })).toBe('/about/');
  });

  it.each(['/art/tiger-hunt/card.webp', '/src/main.ts', '/fonts/savate.woff2'])('leaves %s to Vite', (url) => {
    expect(pageAddress({ method: 'GET', url, headers: { accept: '*/*' } })).toBeNull();
  });

  it('leaves pictures without an ending and forms to Vite', () => {
    expect(pageAddress({ method: 'GET', url: '/picture', headers: { accept: 'image/webp,image/png' } })).toBeNull();
    expect(pageAddress({ method: 'POST', url: '/', headers: PAGE })).toBeNull();
  });
});
