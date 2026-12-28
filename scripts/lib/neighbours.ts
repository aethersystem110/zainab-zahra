/** The page changes its colour from work to work, by paint that is thrown over it. This finds the places where that hardly shows. */
import type { Work } from '../../src/core/types.ts';
import { hexToRgb, rgbToLab } from './colour.ts';
import { apartness } from './suggest-palette.ts';

/** Distance in OKLab. Closer than this, wet paint can hardly be told from the page it lands on. */
const ALIKE = 0.08;

type Page = Pick<Work, 'slug' | 'colours'>;

const labOf = (hex: string) => rgbToLab(hexToRgb(hex));

/** One sentence for every such place, in deck order. After the last work comes the first. */
export function alikePages(works: readonly Page[]): readonly string[] {
  const places = works.length > 2 ? works.length : works.length - 1;
  return works.slice(0, Math.max(0, places)).flatMap((work, i) => {
    const next = works[(i + 1) % works.length];
    // the deck turns both ways, so each is painted over the other
    const pairs = next ? [[next, work], [work, next]] as const : [];
    return pairs.filter(([paint, page]) => apartness(labOf(page.colours.page), labOf(paint.colours.paint)) < ALIKE).map(([paint, page]) =>
      `${paint.slug} lies next to ${page.slug}, and its paint hardly shows on that page. Move one of them in "order", or write another "paint" into "colours" of ${paint.slug}/work.json.`);
  });
}
