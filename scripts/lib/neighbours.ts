/** The page changes its colour from work to work. This finds the places where the change is weak. */
import type { Work } from '../../src/core/types.ts';
import { hexToRgb, rgbToLab } from './colour.ts';
import { apartness } from './suggest-palette.ts';

/** Distance in OKLab. A light green and a turquoise are 0.06 apart, a dark and a middle brown 0.11. */
const ALIKE = 0.1;

type Page = Pick<Work, 'slug' | 'colours'>;

const pageOf = ({ colours }: Page) => rgbToLab(hexToRgb(colours.page));

/** One sentence for every such place, in deck order. After the last work comes the first. */
export function alikePages(works: readonly Page[]): readonly string[] {
  const pairs = works.length > 2 ? works.length : works.length - 1;
  return works.slice(0, Math.max(0, pairs)).flatMap((work, i) => {
    const next = works[(i + 1) % works.length];
    if (!next || apartness(pageOf(work), pageOf(next)) >= ALIKE) return [];
    return [`${work.slug} and ${next.slug} follow each other, and their pages have similar colours. Move one of them in "order", or write other "colours" into its work.json.`];
  });
}
