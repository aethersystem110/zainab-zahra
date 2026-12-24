import { describe, expect, it } from 'vitest';
import { alikePages } from '../../scripts/lib/neighbours.ts';

const works = (...pages: readonly string[]) =>
  pages.map((page, i) => ({ slug: `work-${i + 1}`, colours: { page, name: '#ffffff', ink: '#000000' } }));

describe('pages that follow each other', () => {
  it('are fine when their colours differ in hue or in lightness', () => {
    expect(alikePages(works('#cf3f1f', '#93c08f', '#6f86a3'))).toEqual([]);
    expect(alikePages(works('#e8d9b8', '#33211b', '#c96a33'))).toEqual([]);
  });

  it('are named when hardly anything changes from one to the next', () => {
    const [problem, ...others] = alikePages(works('#cf3f1f', '#93c08f', '#97c493', '#6f86a3'));
    expect(others).toEqual([]);
    expect(problem).toMatch(/^work-2 and work-3 follow each other/);
    expect(problem).toContain('"order"');
  });

  it('includes the last and the first, because the deck has no end', () => {
    expect(alikePages(works('#cf3f1f', '#93c08f', '#cc4122'))).toEqual([expect.stringMatching(/^work-3 and work-1 /)]);
  });

  it('names two works only once, and one alone never', () => {
    expect(alikePages(works('#cf3f1f', '#cc4122'))).toHaveLength(1);
    expect(alikePages(works('#cf3f1f'))).toEqual([]);
    expect(alikePages([])).toEqual([]);
  });
});
