import { describe, expect, it } from 'vitest';
import { alikePages } from '../../scripts/lib/neighbours.ts';

/** Each page with the paint it is thrown in. */
const works = (...pages: readonly (readonly [page: string, paint: string])[]) =>
  pages.map(([page, paint], i) => ({ slug: `work-${i + 1}`, colours: { page, paint, name: '#ffffff', ink: '#000000' } }));

const SAND = ['#f0e6d5', '#d0a368'] as const;
const SAGE = ['#e2e7db', '#8fb096'] as const;
const STONE = ['#edeee5', '#e6e8dd'] as const;

describe('pages that follow each other', () => {
  it('may be alike themselves, as long as the paint of the next one shows on them', () => {
    expect(alikePages(works(SAND, SAGE, SAND))).toEqual([]);
    expect(alikePages(works(SAND, [SAND[0], '#5f8199']))).toEqual([]);
  });

  it('are named when hardly anything can be seen of the change, whichever way the deck turns', () => {
    const [problem, ...others] = alikePages(works(SAND, SAGE, STONE, SAND));
    // the paint of the third one shows neither over the second nor, on the way back, over the fourth
    expect(others).toEqual([expect.stringMatching(/^work-3 lies next to work-4, /)]);
    expect(problem).toMatch(/^work-3 lies next to work-2, /);
    expect(problem).toContain('"paint"');
  });

  it('includes the last and the first, because the deck has no end', () => {
    expect(alikePages(works(STONE, SAND, SAGE))).toEqual([expect.stringMatching(/^work-1 lies next to work-2, /), expect.stringMatching(/^work-1 lies next to work-3, /)]);
  });

  it('names two works only once, and one alone never', () => {
    expect(alikePages(works(SAGE, STONE))).toHaveLength(1);
    expect(alikePages(works(STONE))).toEqual([]);
    expect(alikePages([])).toEqual([]);
  });
});
