import { isLargerThanCard } from '../src/core/cards.ts';
import { pathOf } from '../src/core/routes.ts';
import type { Work } from '../src/core/types.ts';
import { altText, contactLinks, factsLine, standInSentence } from './facts.ts';
import { el, escapeHtml } from './html.ts';
import type { Page, PageData } from './page-list.ts';
import { aspectOf, choiceOf, letterStyle, local } from './picture.ts';

export const colourStyle = ({ colours }: Work): string =>
  `--page:${colours.page};--name:${colours.name};--ink:${colours.ink}`;

const lines = (...parts: readonly string[]): string => parts.filter(Boolean).join('\n');

const link = (href: string, text: string, current = false): string =>
  el('a', { href, 'aria-current': current ? 'page' : null }, escapeHtml(text));

/** Keeps a size together when the line ends. */
const together = (text: string): string =>
  text.replace(/\d[\d.]* by \d[\d.]* (mm|pixels)/g, (size) => size.replaceAll(' ', '\u00a0'));

/** "A stand-" at the end of a line and "in from" on the next one cannot be read, so the word stays whole. */
const wholeWord = (html: string): string => html.replace('stand-in', el('span', { class: 'whole' }, 'stand-in'));

/** What the style sheet needs to set her name beside the first painting and to fill it with a detail. */
const nameStyle = (work: Work, base: string): string =>
  `--aspect:${aspectOf(work)};--letters:url(${local(base, work.files.letters)});${letterStyle(work)}`;

/** The first word and the rest, each marked with the half of the letters that fills it. */
const words = (name: string, sides: readonly [string, string]): string => {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  return [first, rest.join(' ')]
    .map((word, i) => (word ? el('span', { class: sides[i] }, escapeHtml(word)) : ''))
    .filter(Boolean)
    .join(' ');
};

/** Her name, and for visitors without the painted version the way to the other pages. */
const header = (page: Page, { site, base }: PageData): string => {
  const urdu = el('span', { lang: 'ur', dir: 'rtl' }, words(site.nameUrdu, ['right', 'left']));
  const home = el('a', { href: base }, `${words(site.name, ['left', 'right'])} ${urdu}`);
  const isTitle = page.route === 'deck' || page.route === 'about';
  const pages = [
    link(base, 'Paintings', page.route === 'deck'),
    link(pathOf({ view: 'about' }, base), 'About', page.route === 'about'),
  ].join(' ');
  return el(
    'header',
    { class: 'site', style: page.route === 'missing' ? null : nameStyle(page.work, base) },
    lines(
      '',
      el(isTitle ? 'h1' : 'p', { class: 'name' }, home),
      page.route === 'missing' ? '' : el('nav', { class: 'plain-only', 'aria-label': 'Pages' }, pages),
      '',
    ),
  );
};

const image = (work: Work, data: PageData, opened: boolean): string => {
  const choice = opened ? choiceOf(work, data) : null;
  return el('img', {
    src: local(data.base, work.files.card),
    srcset: choice?.srcset,
    sizes: choice?.sizes,
    width: work.cardPixels[0],
    height: work.cardPixels[1],
    loading: 'lazy',
    decoding: 'async',
    alt: altText(work),
  });
};

const facts = (work: Work): string => {
  const origin = standInSentence(work);
  const source =
    origin &&
    el(
      'span',
      { class: 'stand-in' },
      wholeWord(escapeHtml(origin.before)) + link(origin.url, origin.link) + escapeHtml(origin.after),
    );
  return el('p', { class: 'facts' }, [escapeHtml(together(factsLine(work))), source].filter(Boolean).join(' '));
};

/** What only the page of a work says: her note, and where the largest file is. */
const extras = (work: Work, { base }: PageData): string => {
  const [width, height] = work.fullPixels;
  const file = link(local(base, work.files.full), 'Open the picture at full size');
  const size = together(`${width} by ${height} pixels`);
  return lines(
    work.note ? el('p', { class: 'note' }, escapeHtml(work.note)) : '',
    isLargerThanCard(work) ? el('p', { class: 'plain-only' }, `${file}, ${size}.`) : '',
  );
};

const workItem = (work: Work, data: PageData, opened: boolean): string => {
  const address = pathOf({ view: 'work', slug: work.slug }, data.base);
  const title = el(opened ? 'h1' : 'h2', {}, escapeHtml(work.title));
  return el(
    'li',
    {
      class: 'work',
      id: `work-${work.slug}`,
      'data-slug': work.slug,
      'data-kind': work.kind,
      style: `${colourStyle(work)};--aspect:${aspectOf(work)}`,
    },
    lines(
      '',
      el('a', { class: 'picture', href: address, 'aria-current': opened ? 'page' : null }, image(work, data, opened)),
      el('div', { class: 'label' }, lines('', title, facts(work), opened ? extras(work, data) : '', '')),
      '',
    ),
  );
};

/** The whole deck. The page of a work starts with that work and goes on through the deck from there. */
const deck = (page: Page, data: PageData): string => {
  const start = page.route === 'work' ? data.works.indexOf(page.work) : 0;
  const works = [...data.works.slice(start), ...data.works.slice(0, start)];
  const items = works.map((work) => workItem(work, data, page.route === 'work' && work === page.work));
  // Safari only reads a list without bullets as a list when the role says so.
  return el('ol', { class: 'works', role: 'list' }, lines('', ...items, ''));
};

const about = ({ site }: PageData): string => {
  const contact = contactLinks(site.contact).map(({ label, text, url }) =>
    el('p', { class: 'contact' }, `${escapeHtml(label)}: ${link(url, text)}`),
  );
  return el(
    'section',
    { class: 'about', id: 'about', 'aria-labelledby': 'about-title' },
    lines(
      '',
      el('h2', { id: 'about-title' }, 'About'),
      ...site.about.map((text) => el('p', {}, escapeHtml(text))),
      ...contact,
      '',
    ),
  );
};

const missing = ({ base }: PageData): string =>
  el(
    'div',
    { class: 'missing' },
    lines('', el('h1', {}, 'There is no page at this address.'), el('p', {}, link(base, 'Go to the paintings')), ''),
  );

/** Everything between the body tags but the scripts. */
export const bodyHtml = (page: Page, data: PageData): string => {
  if (page.route === 'missing') return lines(header(page, data), el('main', { id: 'main' }, lines('', missing(data), '')));
  const parts = page.route === 'about' ? [about(data), deck(page, data)] : [deck(page, data), about(data)];
  return lines(
    el('canvas', { id: 'stage', 'aria-hidden': 'true' }, ''),
    header(page, data),
    el('main', { id: 'main' }, lines('', ...parts, '')),
    el('div', { id: 'ui' }, ''),
  );
};
