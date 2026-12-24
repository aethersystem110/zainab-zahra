/** The picture for shared links is drawn by the build, the site by the browser. These rules must stay the same in both. */
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { contrast as contrastInBuild } from '../../scripts/lib/colour.ts';
import { ogLayout, scriptAt } from '../../scripts/lib/og-layout.ts';
import { readWords } from '../../scripts/lib/words.ts';
import { contrast, parseHex } from '../../src/core/colour.ts';
import { scriptOf } from '../../src/core/compose.ts';
import { wordsOf } from '../../src/core/layout.ts';

it('Latin and Urdu take turns in the same order', () => {
  expect([0, 1, 2, 13].map(scriptAt)).toEqual([0, 1, 2, 13].map(scriptOf));
});

it.each(['latin', 'urdu'] as const)('the same word stands on the left in %s', async (script) => {
  const sheet = await readWords(join(import.meta.dirname, '../../assets'));
  expect(ogLayout(1.4, script, sheet).names.map(({ word }) => word)).toEqual(wordsOf(script));
});

it.each([['#24120a', '#c96a33'], ['#f3e2c2', '#33211b'], ['#777777', '#ffffff']])('contrast of %s on %s', (ink, page) => {
  expect(contrastInBuild(ink, page)).toBeCloseTo(contrast(parseHex(ink), parseHex(page)), 6);
});
