import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { fontPreloads, headStart, headTags } from '../../plugins/head.ts';
import { pagesOf, type Page, type PageData } from '../../plugins/page-list.ts';
import { cardsFor } from '../../src/core/cards.ts';
import { detail, hers, site, standIn } from './pages.fixture.ts';

const data: PageData = { site, base: '/zainab-zahra/', works: [standIn, detail, hers] };

const pageIn = (file: string, used: PageData): Page => {
  const page = pagesOf(used).find((candidate) => candidate.file === file);
  if (!page) throw new Error(`The fixture has no page ${file}.`);
  return page;
};

const head = (file: string, changes: Partial<PageData> = {}): string => {
  const used = { ...data, ...changes };
  return headTags(pageIn(file, used), used).join('\n');
};

/** Runs the script that begins the downloads and says what it has asked for, in its order. */
const begun = (file: string, { live = true, atOnce = [] as readonly string[], screen = [2560, 1440, 1] as readonly [number, number, number] } = {}) => {
  const script = /^<script>(.*)<\/script>$/.exec(headStart(pageIn(file, data), data, atOnce))?.[1] ?? '';
  const asked: (readonly [string, unknown])[] = [];
  const page = {
    window: {} as { early?: ReadonlyMap<string, unknown> },
    screen: { width: screen[0], height: screen[1] },
    devicePixelRatio: screen[2],
    document: { documentElement: { classList: { contains: (name: string) => live && name === 'live' } } },
    fetch: (...call: [string, unknown]) => { asked.push(call); return `answer to ${call[0]}`; },
  };
  runInNewContext(script, page);
  return { asked, early: page.window.early };
};

const meta = (html: string, name: string): string | undefined =>
  new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`).exec(html)?.[1];

describe('the head of the first page', () => {
  const html = head('index.html');

  it('has her name in both scripts as its title, and the description', () => {
    expect(html).toContain('<title>Zainab Zahra زینب زہرا</title>');
    expect(meta(html, 'description')?.endsWith(site.description)).toBe(true);
  });

  // a chat shows only the first 80 characters or so
  it.each(['index.html', 'about/index.html'])('begins the preview of %s with the museum paintings, while there are any', (file) => {
    const described = (works: PageData['works']) => meta(head(file, { works }), 'og:description');
    expect(described([standIn, detail])).toMatch(/^Museum paintings hold the place until her own are photographed\. [A-Z]/);
    expect(described([standIn, hers])).toMatch(/^Some of the paintings are not hers and belong to museums\. [A-Z]/);
    expect(described([hers])).not.toMatch(/museum|stand/);
  });

  it('calls the painting in the preview a museum painting when it is one', () => {
    expect(meta(html, 'og:image:alt')).toBe('The name Zainab Zahra and a museum painting: Tiger hunt of Ram Singh II');
    expect(meta(head('index.html', { works: [hers] }), 'og:image:alt')).toMatch(/^The name Zainab Zahra and a painting: /);
  });

  it('names its own address, absolute', () => {
    expect(html).toContain('<link rel="canonical" href="https://example.github.io/zainab-zahra/">');
    expect(meta(html, 'og:url')).toBe('https://example.github.io/zainab-zahra/');
  });

  it('shows the picture of the whole site in link previews', () => {
    expect(meta(html, 'og:image')).toBe('https://example.github.io/zainab-zahra/art/og.jpg');
    expect(meta(html, 'twitter:image')).toBe('https://example.github.io/zainab-zahra/art/og.jpg');
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    expect([meta(html, 'og:image:width'), meta(html, 'og:image:height')]).toEqual(['1200', '630']);
  });

  it('colours the browser like the page', () => {
    expect(meta(html, 'theme-color')).toBe('#8f8db4');
  });
});

describe('the head of a work page', () => {
  it('never lets a museum painting pass for hers', () => {
    const html = head('work/tiger-hunt/index.html');
    // some chat apps show only the title, and the painting in the preview stands between the words of her name
    expect(meta(html, 'og:title')).toBe('Tiger hunt of Ram Singh II, a museum painting on Zainab Zahra’s site');
    expect(meta(html, 'og:description')).toBe(
      'Not her work. Cleveland Museum of Art, 1991.168. ' +
      'Kota, India, about 1830 to 1840. 310 by 254 mm. Opaque watercolour, ink and gold on paper.',
    );
    expect(html).not.toMatch(/<title>[^<]*by Zainab Zahra/);
  });

  it('says who painted it when it is hers', () => {
    const html = head('work/night-garden/index.html');
    expect(html).toContain('<title>Night garden &amp; &quot;moths&quot; &lt;2&gt; by Zainab Zahra</title>');
    expect(meta(html, 'description')).toBe('A miniature by Zainab Zahra. Lahore, 2026. 120 by 180 mm. Gouache on wasli.');
  });

  it('uses the address, the picture and the colour of that work', () => {
    const html = head('work/dark-water/index.html');
    expect(meta(html, 'og:url')).toBe('https://example.github.io/zainab-zahra/work/dark-water/');
    expect(meta(html, 'og:image')).toBe('https://example.github.io/zainab-zahra/art/dark-water/og.jpg');
    expect(meta(html, 'og:image:alt')).toBe('The name Zainab Zahra and a museum painting: Dark water');
    expect(meta(html, 'theme-color')).toBe('#33211b');
  });
});

describe('what is loaded early', () => {
  it('is what every page needs at once, then the painting, then its letters', () => {
    const { asked, early } = begun('index.html', { atOnce: ['/zainab-zahra/words.webp'] });
    const addresses = ['words.webp', 'art/tiger-hunt/card.webp', 'art/tiger-hunt/letters.webp'].map((file) => `/zainab-zahra/${file}`);
    expect(asked.map(([address]) => address)).toEqual(addresses);
    expect([...(early ?? [])]).toEqual(addresses.map((address) => [address, `answer to ${address}`]));
  });

  it('is the card that the script will use on the same screen', () => {
    for (const screen of [[390, 844, 3], [1366, 768, 1], [1920, 1080, 1], [820, 1180, 2], [1440, 900, 2], [650, 900, 2]] as const) {
      const [width, height, ratio] = screen;
      const [used] = cardsFor([standIn], Math.min(width, height) * ratio);
      expect(begun('index.html', { screen }).asked[0]![0]).toBe(`/zainab-zahra/${used!.files.card}`);
    }
  });

  it('lets the script and the style sheet go first', () => {
    for (const [, options] of begun('index.html').asked) expect(options).toEqual({ priority: 'low' });
  });

  it('is the painting the page is about, not the first one', () => {
    const addresses = begun('work/dark-water/index.html').asked.map(([address]) => address);
    expect(addresses).toContain('/zainab-zahra/art/dark-water/card.webp');
    expect(addresses.join()).not.toContain('tiger-hunt');
  });

  it('is nothing where the plain page is shown', () => {
    expect(begun('index.html', { live: false })).toEqual({ asked: [], early: undefined });
  });

  it('cannot be left by a strange address', () => {
    expect(headStart(pageIn('index.html', data), data, ['/</script>'])).toContain('/\\u003c/script>');
  });

  it('asks for the fonts in the way the style sheet does, because otherwise they would load twice', () => {
    expect(fontPreloads(data)).toContain(
      '<link rel="preload" href="/zainab-zahra/fonts/savate.woff2" as="font" type="font/woff2" crossorigin>',
    );
  });
});

describe('search engines', () => {
  it('are kept away until the site is listed', () => {
    expect(meta(head('index.html'), 'robots')).toBe('noindex');
    expect(meta(head('index.html', { site: { ...site, listed: true } }), 'robots')).toBeUndefined();
  });

  it('never list the page for wrong addresses, which has no address of its own', () => {
    const html = head('404.html', { site: { ...site, listed: true } });
    expect(meta(html, 'robots')).toBe('noindex');
    expect(html).not.toContain('canonical');
    expect(html).not.toContain('og:');
  });
});
