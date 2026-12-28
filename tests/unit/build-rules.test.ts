import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteErrors, workErrors, workWarnings } from '../../scripts/lib/rules.ts';
import type { Site, WorkFile } from '../../src/core/types.ts';

const WORK = {
  title: 'A kneeling holy man',
  kind: 'miniature',
  date: 'about 1600',
  colours: { page: '#c96a33', name: '#4f8cc4', ink: '#24120a' },
  letters: { zoom: 5, left: [0.42, 0.62], right: [0.55, 0.8] },
  pigments: [
    { name: 'orange', hex: '#c96a33' },
    { name: 'blue', hex: '#4f8cc4' },
    { name: 'white', hex: '#efe9dc' },
  ],
} as const satisfies WorkFile;

const FULL: WorkFile = {
  ...WORK,
  detailOf: 'Album page',
  place: 'India, Mughal',
  medium: 'Opaque watercolour on paper',
  size: { width: 120, height: 200 },
  note: 'One sentence.',
  description: 'A man kneels.',
  standIn: { museum: 'Cleveland Museum of Art', accession: '1.2', url: 'https://example.org/1', licence: 'CC0' },
  crop: [0.1, 0, 0.9, 1],
};

const SITE: Site = {
  url: 'https://example.org/zainab-zahra/',
  name: 'Zainab Zahra',
  nameUrdu: 'زینب زہرا',
  description: 'Zainab Zahra paints.',
  listed: false,
  contact: { email: null, instagram: null },
  about: ['One paragraph.'],
  order: ['tiger-hunt', 'diwali'],
};

const without = (value: object, field: string): object =>
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== field));

describe('a work.json', () => {
  it('passes with only the required fields, and with all of them', () => {
    expect(workErrors(WORK)).toEqual([]);
    expect(workErrors(FULL)).toEqual([]);
  });

  it.each(['title', 'date'])('needs %s', (field) => {
    expect(workErrors(without(WORK, field))).toEqual([`"${field}" is missing.`]);
  });

  it('need not say what kind it is, and can give its size in her own words', () => {
    expect(workErrors(without(WORK, 'kind'))).toEqual([]);
    expect(workErrors({ ...WORK, dimensions: '8.5” x 6.5”' })).toEqual([]);
    expect(workErrors({ ...WORK, dimensions: 8.5 })).toEqual([expect.stringContaining('"dimensions" must be text')]);
  });

  it('can name the paint its page is thrown in', () => {
    expect(workErrors({ ...WORK, colours: { ...WORK.colours, paint: '#d0a368' } })).toEqual([]);
    expect(workErrors({ ...WORK, colours: { ...WORK.colours, paint: 'sand' } })).toEqual([expect.stringContaining('"colours paint" must be a colour')]);
  });

  it('may leave colours, letters and pigments to the build', () => {
    const facts = { title: 'Blue garden', kind: 'abstract', date: '2026' } as const;
    expect(workErrors(facts)).toEqual([]);
    expect(workWarnings(facts, { width: 120, height: 200 })).toEqual([]);
    for (const field of ['colours', 'letters', 'pigments']) expect(workErrors(without(WORK, field))).toEqual([]);
  });

  it('names a field it does not know and lists the ones it does', () => {
    const [error, ...rest] = workErrors({ ...WORK, colour: '#ffffff' });
    expect(rest).toEqual([]);
    expect(error).toContain('"colour" is not a field');
    expect(error).toContain('colours');
  });

  it('finds unknown and missing fields further in', () => {
    const colours = { page: '#c96a33', ink: '#24120a', title: 'x' };
    expect(workErrors({ ...WORK, colours })).toEqual([
      '"colours name" is missing.',
      expect.stringContaining('"colours title" is not a field'),
    ]);
  });

  it('lists all problems at once', () => {
    const errors = workErrors({ ...WORK, title: '', date: 1600, kind: 'oil', letters: { ...WORK.letters, zoom: 20 } });
    expect(errors).toHaveLength(4);
    expect(errors.join('\n')).toMatch(/"title".*empty[\s\S]*"kind"[\s\S]*"date".*quotes[\s\S]*"letters zoom"/);
  });

  it('does not let one problem of a field hide another', () => {
    expect(workErrors({ ...WORK, colours: { page: '#ffffff', name: 'blue', ink: '#eeeeee' } })).toEqual([
      expect.stringContaining('"colours name" must be a colour'),
      expect.stringContaining('hard to read'),
    ]);
    expect(workErrors({ ...WORK, crop: [0.9, -0.1, 0.1, 1] })).toEqual([
      expect.stringContaining('"crop 2"'),
      expect.stringContaining('"crop" right (0.1)'),
    ]);
  });

  it.each([[[0.1, 0, -0.1, 1]], [[1.1, 0, 0.5, 1]]])('says one thing about the number that is wrong in the crop %j', (crop) => {
    expect(workErrors({ ...WORK, crop })).toHaveLength(1);
  });

  it.each([[null], [[]], ['text'], [3]])('refuses %j as a whole', (value) => {
    expect(workErrors(value)).toHaveLength(1);
  });
});

describe('colours', () => {
  it.each(['green', '#fff', 'c96a33', 12])('refuses %j', (page) => {
    expect(workErrors({ ...WORK, colours: { ...WORK.colours, page } })).toEqual([
      expect.stringContaining('"colours page" must be a colour'),
    ]);
  });

  it('refuses ink that cannot be read on the page and says how far off it is', () => {
    const errors = workErrors({ ...WORK, colours: { page: '#ffffff', name: '#4f8cc4', ink: '#8a8a8a' } });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('3.45');
    expect(errors[0]).toContain('4.5');
  });

  it('does not round a failing contrast up to a passing one', () => {
    const errors = workErrors({ ...WORK, colours: { page: '#ffffff', name: '#4f8cc4', ink: '#777777' } });
    expect(errors[0]).toContain('4.47');
  });

  it('checks every pigment', () => {
    const pigments = [...WORK.pigments.slice(0, 2), { name: 'white', hex: 'white' }];
    expect(workErrors({ ...WORK, pigments })).toEqual([expect.stringContaining('"pigments 3 hex"')]);
  });

  it('wants 3 to 6 pigments', () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ name: `colour ${i}`, hex: `#00000${i}` }));
    expect(workErrors({ ...WORK, pigments: WORK.pigments.slice(0, 2) })[0]).toContain('3 to 6');
    expect(workErrors({ ...WORK, pigments: many })[0]).toContain('3 to 6');
    expect(workErrors({ ...WORK, pigments: many.slice(0, 6) })).toEqual([]);
  });
});

describe('crop and letters', () => {
  it.each([
    [[0.1, 0, 0.9]], [[0.1, 0, 1.2, 1]], [[-0.1, 0, 1, 1]], ['all'], [[0.1, '0', 0.9, 1]],
  ])('refuses the crop %j', (crop) => {
    expect(workErrors({ ...WORK, crop }).length).toBeGreaterThan(0);
  });

  it('refuses a crop whose sides are swapped or nearly touch', () => {
    expect(workErrors({ ...WORK, crop: [0.9, 0, 0.1, 1] })[0]).toContain('left');
    expect(workErrors({ ...WORK, crop: [0, 0.5, 1, 0.52] })[0]).toContain('top');
  });

  it.each([0.1, 0.3, 0.7, 0.9])('allows a crop of exactly the least width from %d on', (left) => {
    expect(workErrors({ ...WORK, crop: [left, 0, Number((left + 0.05).toFixed(2)), 1] })).toEqual([]);
  });

  it('refuses spots outside the painting', () => {
    expect(workErrors({ ...WORK, letters: { ...WORK.letters, left: [1.4, 0.5] } })[0]).toContain('"letters left 1"');
    expect(workErrors({ ...WORK, letters: { ...WORK.letters, right: [0.4] } })[0]).toContain('"letters right"');
  });

  it.each([1.9, 14.1, Number.NaN, '5'])('refuses the zoom %j', (zoom) => {
    expect(workErrors({ ...WORK, letters: { ...WORK.letters, zoom } })[0]).toContain('"letters zoom"');
  });

  it.each([2, 14])('allows the zoom %j', (zoom) => {
    expect(workErrors({ ...WORK, letters: { ...WORK.letters, zoom } })).toEqual([]);
  });
});

describe('the smaller fields', () => {
  it('wants millimetres as positive numbers', () => {
    expect(workErrors({ ...WORK, size: { width: 0, height: 200 } })[0]).toContain('"size width"');
    expect(workErrors({ ...WORK, size: { width: '12 cm', height: 200 } })[0]).toContain('"size width"');
  });

  it('wants a museum painting to be named completely, with a safe link and the right licence', () => {
    const standIn = { museum: 'The Met', url: 'http://example.org', licence: 'CC BY' };
    const errors = workErrors({ ...WORK, standIn }).join('\n');
    expect(errors).toContain('"standIn accession" is missing');
    expect(errors).toContain('"standIn url"');
    expect(errors).toContain('"standIn licence" must be "CC0"');
    // A browser forgives the lost slash, a chat app that fetches the address does not.
    expect(workErrors({ ...WORK, standIn: { ...FULL.standIn, url: 'https:/example.org/1' } })).toHaveLength(1);
  });
});

it('takes the example in the README as it stands', async () => {
  const readme = await readFile(join(import.meta.dirname, '../../README.md'), 'utf8');
  const [, example = ''] = /```json\n(.*?)```/s.exec(readme) ?? [];
  const work = JSON.parse(example) as WorkFile;
  expect(workErrors(work)).toEqual([]);
  expect(workWarnings(work, work.size!)).toEqual([]);
});

describe('warnings about a work', () => {
  const picture = { width: 1200, height: 2000 };

  it('has none for a sound file', () => {
    expect(workWarnings({ ...FULL, size: { width: 120, height: 200 } }, picture)).toEqual([]);
  });

  it('notices a spot for the letters that lies outside the shown part', () => {
    const work = { ...FULL, letters: { ...WORK.letters, left: [0.05, 0.5] as const } };
    expect(workWarnings(work, picture)).toEqual([expect.stringContaining('"letters left"')]);
  });

  it('notices millimetres that do not fit the shape of the picture', () => {
    expect(workWarnings({ ...FULL, size: { width: 200, height: 120 } }, picture)).toEqual([
      expect.stringContaining('"size"'),
    ]);
  });

  it('notices words that take more room than a phone has beside a painting', () => {
    const work = { ...FULL, size: { width: 120, height: 200 } };
    expect(workWarnings({ ...work, title: 'a'.repeat(80), note: 'b'.repeat(240) }, picture)).toEqual([]);
    expect(workWarnings({ ...work, title: 'a'.repeat(81), note: 'b'.repeat(300) }, picture)).toEqual([
      '"title" has 81 characters. On a phone more than 80 run into the painting.',
      '"note" has 300 characters. On a phone more than 240 run into the painting.',
    ]);
  });

  it('notices the same pigment twice', () => {
    const pigments = [...WORK.pigments, { name: 'blue', hex: '#4f8cc5' }];
    expect(workWarnings({ ...FULL, pigments }, picture)).toEqual([expect.stringContaining('"blue"')]);
  });
});

describe('site.json', () => {
  it('passes when complete', () => {
    expect(siteErrors(SITE)).toEqual([]);
    expect(siteErrors({ ...SITE, contact: { email: 'a@example.org', instagram: 'zainab' } })).toEqual([]);
  });

  it.each([
    'http://example.org/', 'https://example.org/zainab', 'example.org/', '', null, 'http://example.org', 'https:/example.org/',
    ' https://example.org/', 'https://example.org/ ', 'https://example.org/?a=/', 'https://example.org/#/', 'https:///',
  ])('refuses the address %j and says all it has to be', (url) => {
    expect(siteErrors({ ...SITE, url })).toEqual([
      expect.stringMatching(/^"url" must be a web address that starts with https:\/\/ and ends with a slash, not /),
    ]);
  });

  it.each(['https://example.org/', 'https://zainab.example/', 'https://example.org:8443/a/b/'])('takes the address %j', (url) => {
    expect(siteErrors({ ...SITE, url })).toEqual([]);
  });

  it.each(['Tiger Hunt', 'tiger_hunt', '-tiger', 'tiger--hunt', '../tiger', ''])('refuses the slug %j', (slug) => {
    expect(siteErrors({ ...SITE, order: ['diwali', slug] })).toEqual([expect.stringContaining('"order 2"')]);
  });

  it('refuses a work named twice, and an empty order', () => {
    expect(siteErrors({ ...SITE, order: ['diwali', 'tiger-hunt', 'diwali'] })).toEqual([
      '"order" names "diwali" more than once.',
    ]);
    expect(siteErrors({ ...SITE, order: [] })).toHaveLength(1);
    expect(siteErrors({ ...SITE, order: ['diwali', 'Two', 'diwali'] })).toEqual([
      expect.stringContaining('"order 2"'),
      '"order" names "diwali" more than once.',
    ]);
  });

  it('wants listed to be true or false and contact to be complete', () => {
    expect(siteErrors({ ...SITE, listed: 'no' })[0]).toContain('"listed"');
    expect(siteErrors({ ...SITE, contact: { email: null } })).toEqual(['"contact instagram" is missing.']);
    expect(siteErrors({ ...SITE, contact: { email: 'nobody', instagram: null } })[0]).toContain('"contact email"');
  });
});
