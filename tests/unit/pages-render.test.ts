import { describe, expect, it } from 'vitest';
import { pagesOf, type PageData } from '../../plugins/page-list.ts';
import { renderPage } from '../../plugins/render.ts';
import type { Work } from '../../src/core/types.ts';
import { hers, site } from './pages.fixture.ts';

/** What Vite hands over: the template with the script and the style sheet at the end of its head. */
const SHELL = [
  '<html style="{{colours}}"><head><script>start()</script><!--head--><script type="module" src="/code.js"></script>',
  '<link rel="stylesheet" href="/style.css"></head>',
  '<body data-route="{{route}}" data-slug="{{slug}}" style="{{colours}}"><!--body--></body></html>',
].join('\n');

const render = (work: Work, file = 'work/night-garden/index.html', shell = SHELL): string => {
  const data: PageData = { site, base: '/', works: [work] };
  const page = pagesOf(data).find((candidate) => candidate.file === file);
  if (!page) throw new Error(`The fixture has no page ${file}.`);
  return renderPage(shell, page, data, ['/listed.webp']);
};

describe('renderPage', () => {
  it('fills every mark of the template', () => {
    const html = render(hers);
    expect(html).not.toMatch(/\{\{|<!--/);
    expect(html).toContain('<body data-route="work" data-slug="night-garden" style="--page:#7cbdb6;');
  });

  it('begins the downloads in front of the style sheet, which would hold the script up, and names the fonts last', () => {
    const html = render(hers);
    const places = ['start()', 'window.early', '/listed.webp', '/art/night-garden/card.webp', 'src="/code.js"', 'href="/style.css"', '/fonts/', '</head>'];
    const found = places.map((place) => html.indexOf(place));
    expect(found).not.toContain(-1);
    expect(found).toEqual(found.toSorted((one, two) => one - two));
  });

  it.each(['{{slug}} and {{route}}', "$& $1 $' $`", '{{colours}}'])('leaves the title %s as it is', (title) => {
    expect(render({ ...hers, title }).replaceAll('&amp;', '&')).toContain(`<h1>${title}</h1>`);
  });

  it('keeps code away from the page for wrong addresses', () => {
    expect(render(hers, '404.html')).not.toMatch(/<script|listed/);
  });

  it.each(['<!--head-->', '<!--body-->', '{{slug}}'])('says so when the template has lost %s', (mark) => {
    expect(() => render(hers, 'index.html', SHELL.replace(mark, ''))).toThrow(`index.html has lost the mark ${mark}`);
  });
});
