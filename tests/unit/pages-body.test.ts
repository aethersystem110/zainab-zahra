import { describe, expect, it } from 'vitest';
import { bodyHtml } from '../../plugins/body.ts';
import { pagesOf, type PageData } from '../../plugins/page-list.ts';
import type { Work } from '../../src/core/types.ts';
import { detail, hers, site, standIn } from './pages.fixture.ts';

const data: PageData = { site, base: '/zainab-zahra/', works: [standIn, detail, hers] };

const body = (file: string, changes: Partial<PageData> = {}): string => {
  const used = { ...data, ...changes };
  const page = pagesOf(used).find((candidate) => candidate.file === file);
  if (!page) throw new Error(`The fixture has no page ${file}.`);
  return bodyHtml(page, used);
};

const slugs = (html: string): readonly string[] => [...html.matchAll(/data-slug="([^"]*)"/g)].map((m) => m[1]!);
const count = (html: string, pattern: RegExp): number => [...html.matchAll(pattern)].length;

describe('the first page', () => {
  const html = body('index.html');

  it('has the parts the painted version is built on', () => {
    expect(html).toContain('<canvas id="stage" aria-hidden="true"></canvas>');
    expect(html).toContain('<main id="main">');
    expect(html).toContain('<div id="ui"></div>');
    expect(html).toContain('<section class="about" id="about"');
  });

  it('has her name as its only h1, in both scripts', () => {
    expect(count(html, /<h1/g)).toBe(1);
    const name = /<h1 class="name"><a href="\/zainab-zahra\/">(.*?)<\/a><\/h1>/.exec(html)?.[1] ?? '';
    expect(name.replace(/<[^>]*>/g, '')).toBe('Zainab Zahra زینب زہرا');
    expect(name).toContain('<span lang="ur" dir="rtl">');
  });

  it('marks which half of the letters fills each word, and Urdu starts on the right', () => {
    expect(html).toContain('<span class="left">Zainab</span> <span class="right">Zahra</span>');
    expect(html).toContain('<span class="right">زینب</span> <span class="left">زہرا</span>');
  });

  it('lists every work once, in deck order, with its colours', () => {
    expect(slugs(html)).toEqual(['tiger-hunt', 'dark-water', 'night-garden']);
    expect(html).toContain('id="work-dark-water" data-slug="dark-water" data-kind="abstract"');
    expect(html).toContain('style="--page:#33211b;--name:#d9a043;--ink:#f3e2c2;--aspect:1.5"');
  });

  it('links each picture to its page and keeps room for it', () => {
    expect(html).toContain('href="/zainab-zahra/work/dark-water/"');
    expect(html).toContain(
      '<img src="/zainab-zahra/art/dark-water/card.webp" width="800" height="1200" loading="lazy" decoding="async" alt="Dark water">',
    );
  });

  it('lets the browser load each picture when it comes near', () => {
    expect(count(html, /<img/g)).toBe(3);
    expect(count(html, /loading="lazy" decoding="async"/g)).toBe(3);
  });

  it('tells the style sheet how high the first painting is and what fills her name', () => {
    expect(html).toContain('<header class="site" style="--aspect:0.8194;--drop:#15131f33;--letters:url(/zainab-zahra/art/tiger-hunt/letters.webp);');
    // 0.2 by 0.15 shown widths at an enlargement of 6, two halves above each other, a spot in the middle of each
    expect(html).toContain(';--wide:1.2;--high:1.8;--left-x:0.5;--left-y:0.25;--right-x:0.5;--right-y:0.75"');
  });

  it('says where a stand-in comes from', () => {
    expect(html).toContain(
      'Not her work. <a href="https://clevelandart.org/art/1991.168">Cleveland Museum of Art, 1991.168</a>.',
    );
  });

  it('keeps a size and a date together when the line ends', () => {
    expect(html).toContain('Kota, India, about\u00a01830 to 1840. 310\u00a0by\u00a0254\u00a0mm. Opaque watercolour');
  });

  it('writes signs from the data as text', () => {
    expect(html).toContain('<h2>Night garden &amp; &quot;moths&quot; &lt;2&gt;</h2>');
    expect(html).toContain('A second paragraph with &lt;b&gt;signs&lt;/b&gt;.');
  });

  it('keeps her notes for the pages of the works', () => {
    expect(html).not.toContain(hers.note);
  });
});

describe('the page of a work', () => {
  const html = body('work/dark-water/index.html');

  it('starts with that work and goes on through the deck from there', () => {
    expect(slugs(html)).toEqual(['dark-water', 'night-garden', 'tiger-hunt']);
  });

  it('has the title of the work as its only h1', () => {
    expect(count(html, /<h1/g)).toBe(1);
    expect(html).toContain('<h1>Dark water</h1>');
    expect(html).toContain('<p class="name">');
  });

  it('offers the larger picture', () => {
    expect(html).toContain(
      'srcset="/zainab-zahra/art/dark-water/card.webp 800w, /zainab-zahra/art/dark-water/full.webp 2000w"',
    );
    expect(html).toContain(
      '<a href="/zainab-zahra/art/dark-water/full.webp">Open the picture at full size</a>, 2000\u00a0by\u00a03000\u00a0pixels.',
    );
  });

  it('does not offer a large picture that is no larger than the card', () => {
    const small: Work = { ...detail, cardPixels: [754, 1030], fullPixels: [754, 1030] };
    const page = body('work/dark-water/index.html', { works: [standIn, small, hers] });
    expect(page).not.toContain('srcset');
    expect(page).not.toContain('full size');
  });

  it('has the note of the artist', () => {
    expect(body('work/night-garden/index.html')).toContain('<p class="note">I painted this from memory.</p>');
  });
});

describe('the page about her', () => {
  it('says whose the paintings are', () => {
    expect(body('about/index.html')).toContain('<p>The paintings marked “Not her work” belong to the Cleveland Museum of Art and the ');
    expect(body('about/index.html', { works: [hers] })).not.toContain('Not her work');
  });

  it('starts with the text and still holds every work', () => {
    const html = body('about/index.html');
    expect(html.indexOf('id="about"')).toBeLessThan(html.indexOf('class="works"'));
    expect(slugs(html)).toHaveLength(3);
  });

  it('shows only the ways to reach her that are filled in', () => {
    expect(body('about/index.html')).not.toContain('mailto:');
    const contact = { email: 'hello@example.com', instagram: '@zainab.paints' };
    const html = body('about/index.html', { site: { ...site, contact } });
    expect(html).toContain('<a href="mailto:hello@example.com">hello@example.com</a>');
    expect(html).toContain('<a href="https://www.instagram.com/zainab.paints/">zainab.paints</a>');
  });
});

describe('the page for wrong addresses', () => {
  const html = body('404.html');

  it('has one sentence and a link back, and no part of the painted version', () => {
    expect(html).toContain('<h1>There is no page at this address.</h1>');
    expect(html).toContain('href="/zainab-zahra/"');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('class="works"');
  });
});
