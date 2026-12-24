import { parseRoute, pathOf, type Route } from '../src/core/routes.ts';
import type { Site, Work } from '../src/core/types.ts';

/** Everything the pages are made from. */
export interface PageData {
  readonly site: Site;
  /** Path of the public address, for example "/zainab-zahra/". */
  readonly base: string;
  /** In deck order, never empty. */
  readonly works: readonly [Work, ...Work[]];
}

export interface Page {
  readonly route: Route['view'] | 'missing';
  /** The work the page is about. Every other page wears the colours of the first one. */
  readonly work: Work;
  /** Address below the base path: '' for the first page. */
  readonly path: string;
  /** Where the page lies in dist. */
  readonly file: string;
}

const pageOf = (route: Route, work: Work): Page => {
  const path = pathOf(route, '');
  return { route: route.view, work, path, file: `${path}index.html` };
};

export const pagesOf = ({ works }: PageData): readonly Page[] => [
  pageOf({ view: 'deck' }, works[0]),
  ...works.map((work) => pageOf({ view: 'work', slug: work.slug }, work)),
  pageOf({ view: 'about' }, works[0]),
  { route: 'missing', work: works[0], path: '404.html', file: '404.html' },
];

/** The page for an address below the base path, given with its leading slash. */
export const pageAt = (address: string, data: PageData): Page => {
  const pages = pagesOf(data);
  const route = parseRoute(address, '/');
  const path = route && pathOf(route, '');
  return pages.find((page) => page.path === path) ?? pages[pages.length - 1]!;
};
