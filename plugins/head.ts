import { FINE_FROM } from '../src/core/cards.ts';
import type { Work } from '../src/core/types.ts';
import { altText, factsLine, standInSentence, titleOf } from './facts.ts';
import { el, escapeHtml } from './html.ts';
import type { Page, PageData } from './page-list.ts';
import { absolute, local } from './picture.ts';

const FONTS = ['fonts/savate.woff2', 'fonts/anek-latin.woff2'];
const KINDS = { miniature: 'A miniature', abstract: 'An abstract' } as const;

interface Words {
  /** For the browser's tab and for search results. */
  readonly title: string;
  /** For link previews. */
  readonly shared: string;
  readonly description: string;
}

/** A museum painting must never pass for one of hers, not even in a link preview. */
const workWords = (work: Work, name: string): Words => {
  const title = titleOf(work, name);
  const origin = standInSentence(work);
  if (!origin) return { title, shared: title, description: `${KINDS[work.kind]} by ${name}. ${factsLine(work)}` };
  const source = origin.before + origin.link + origin.after;
  return {
    title,
    shared: work.title,
    description: `A museum painting that stands in on ${name}’s site. It is not her work. ${factsLine(work)} ${source}`,
  };
};

/** The preview of the whole site shows a painting beside her name, so it says when that is not hers either. */
const withStandIns = (text: string, works: readonly Work[]): string => {
  const standIns = works.filter((work) => work.standIn).length;
  if (standIns === 0) return text;
  if (standIns === works.length) return `${text} For now, museum paintings stand in for hers.`;
  return `${text} Some of the paintings are museum works that stand in for hers.`;
};

const wordsOf = (page: Page, { site, works }: PageData): Words => {
  const same = (title: string, description: string): Words => ({ title, shared: title, description });
  switch (page.route) {
    case 'deck':
      return same(`${site.name} ${site.nameUrdu}`, withStandIns(site.description, works));
    case 'work':
      return workWords(page.work, site.name);
    case 'about':
      return same(`About ${site.name}`, withStandIns(site.about[0] ?? site.description, works));
    case 'missing':
      return same(`Page not found, ${site.name}`, 'There is no page at this address.');
  }
};

const named = (name: string, content: string): string => el('meta', { name, content });
const property = (name: string, content: string): string => el('meta', { property: name, content });

const previewTags = (page: Page, { site }: PageData, words: Words): readonly string[] => {
  const picture = absolute(site.url, page.route === 'work' ? page.work.files.og : 'art/og.jpg');
  const alt = `The name ${site.name} and a ${page.work.standIn ? 'museum painting' : 'painting'}: ${altText(page.work)}`;
  return [
    property('og:type', 'website'),
    property('og:site_name', site.name),
    property('og:url', absolute(site.url, page.path)),
    property('og:title', words.shared),
    property('og:description', words.description),
    property('og:image', picture),
    property('og:image:width', '1200'),
    property('og:image:height', '630'),
    property('og:image:alt', alt),
    named('twitter:card', 'summary_large_image'),
    named('twitter:title', words.shared),
    named('twitter:description', words.description),
    named('twitter:image', picture),
    named('twitter:image:alt', alt),
  ];
};

/** The style sheet names them, so without these tags a browser would find out late. */
export const fontPreloads = ({ base }: PageData): readonly string[] =>
  FONTS.map((file) =>
    el('link', { rel: 'preload', href: local(base, file), as: 'font', type: 'font/woff2', crossorigin: true }),
  );

/**
 * Begins to load what the painted version shows first, and only where there will be one. The script that
 * paints takes these downloads over, see src/render/bitmap.ts. <link rel="preload"> would be shorter, but
 * Safari does not reuse such a file for fetch() and loads it twice. The low priority lets the script and
 * the style sheet go first on a slow line.
 */
export const headStart = ({ work }: Page, { base }: PageData, atOnce: readonly string[]): string => {
  const { card, small, letters } = work.files;
  const quoted = (file: string): string => JSON.stringify(file).replaceAll('<', '\\u003c');
  // the same choice as cardsFor in src/core/cards.ts
  const fine = `Math.min(screen.width, screen.height) * devicePixelRatio >= ${FINE_FROM}`;
  const files = [
    ...atOnce.map(quoted),
    `${fine} ? ${quoted(local(base, card))} : ${quoted(local(base, small))}`,
    quoted(local(base, letters)),
  ];
  return `<script>if (document.documentElement.classList.contains('live')) window.early = new Map([${files.join(', ')}].map((url) => [url, fetch(url, { priority: 'low' })]));</script>`;
};

/** Everything in the head that differs from page to page, one tag a line. */
export const headTags = (page: Page, data: PageData): readonly string[] => {
  const { site, base } = data;
  const words = wordsOf(page, data);
  const found = page.route !== 'missing';
  return [
    el('title', {}, escapeHtml(words.title)),
    named('description', words.description),
    ...(site.listed && found ? [] : [named('robots', 'noindex')]),
    named('theme-color', page.work.colours.page),
    ...(found ? [el('link', { rel: 'canonical', href: absolute(site.url, page.path) })] : []),
    el('link', { rel: 'icon', href: local(base, 'favicon.svg'), type: 'image/svg+xml' }),
    ...(found ? previewTags(page, data, words) : []),
  ];
};

