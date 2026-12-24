import { bodyHtml, colourStyle } from './body.ts';
import { fontPreloads, headStart, headTags } from './head.ts';
import { escapeHtml } from './html.ts';
import type { Page, PageData } from './page-list.ts';

const SCRIPTS = /\s*<script\b[^>]*>[\s\S]*?<\/script>/g;
const MARKS = /<!--(?:head|body)-->|\{\{\w+\}\}|<\/head>/g;
const NEXT_TAG = '\n    ';

/** Fills all marks in one go, so that a title that looks like a mark stays a title. */
const fill = (html: string, contents: ReadonlyMap<string, string>): string => {
  for (const mark of contents.keys()) {
    if (!html.includes(mark)) throw new Error(`index.html has lost the mark ${mark}, so the pages cannot be made.`);
  }
  return html.replace(MARKS, (mark) => contents.get(mark) ?? mark);
};

/**
 * One finished page. `shell` is index.html after Vite has put its own tags in, `atOnce` holds the
 * addresses of the files that the painted version needs at once on every page.
 */
export const renderPage = (shell: string, page: Page, data: PageData, atOnce: readonly string[]): string => {
  // The page for wrong addresses stays plain HTML: nothing on it can fail to start.
  const isPlain = page.route === 'missing';
  const head = [...headTags(page, data), ...(isPlain ? [] : [headStart(page, data, atOnce)])];
  return fill(isPlain ? shell.replace(SCRIPTS, '') : shell, new Map([
    // In front of the style sheet, because a script behind one has to wait for it.
    ['<!--head-->', head.join(NEXT_TAG)],
    // Behind the script, which Vite puts at the end of the head: a slow line brings the files in this
    // order, and nothing can be painted before the script is there.
    ['</head>', `  ${fontPreloads(data).join(NEXT_TAG)}\n  </head>`],
    ['{{route}}', page.route],
    ['{{slug}}', page.route === 'work' ? escapeHtml(page.work.slug) : ''],
    ['{{colours}}', escapeHtml(colourStyle(page.work))],
    ['<!--body-->', bodyHtml(page, data)],
  ]));
};
