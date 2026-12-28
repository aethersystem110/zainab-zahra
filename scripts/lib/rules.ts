/** What content/site.json and content/works/<slug>/work.json have to look like. */
import { MOST } from '../../src/core/layout.ts';
import type { Box, ColoursFile, LetterSpots, Pigment, Point, Site, StandIn, WorkFile } from '../../src/core/types.ts';
import { both, colour, folderAddress, listOf, matching, numberFrom, oneOf, orNull, record, text, webAddress, yesOrNo } from './checks.ts';
import type { Check } from './checks.ts';
import { contrast, isHex } from './colour.ts';
import type { Size } from './windows.ts';

const LEAST_CONTRAST = 4.5;
/** A shown part thinner than this share of the painting is a slip of the hand. */
const LEAST_CROP = 0.05;
/** How far the proportions in millimetres may be off before it is worth a look. */
const SIZE_TOLERANCE = 0.05;
const MILLIMETRES = numberFrom(1, 20_000);
const SHARE = numberFrom(0, 1);
/** 0.95 - 0.9 is a hair less than 0.05 in floating point. */
const HAIR = 1e-9;

/** Items of a list and fields of a group, or none when it is something else. */
const itemsOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const fieldsOf = (value: unknown): Readonly<Record<string, unknown>> => ({ ...(value as object | null) });
const isShare = (value: unknown): value is number => SHARE(value, '').length === 0;

const readableInk: Check = (value) => {
  const { ink, page } = fieldsOf(value);
  if (!isHex(ink) || !isHex(page)) return [];
  const found = contrast(ink, page);
  if (found >= LEAST_CONTRAST) return [];
  // Cut, not rounded: 4.497 must not be reported as 4.5.
  const shown = (Math.floor(found * 100) / 100).toFixed(2);
  return [
    `"colours ink" ${ink} is hard to read on "colours page" ${page}. The contrast is ${shown} and has to be at least ${LEAST_CONTRAST}.`,
  ];
};

/** The four numbers are left, top, right, bottom. */
const sensibleCrop: Check = (value) => {
  const [left, top, right, bottom] = itemsOf(value);
  const sides = [['right', right, 'left', left], ['bottom', bottom, 'top', top]] as const;
  return sides.flatMap(([one, far, other, near]) =>
    isShare(far) && isShare(near) && far - near < LEAST_CROP - HAIR
      ? [`"crop" ${one} (${far}) has to be at least ${LEAST_CROP} more than ${other} (${near}).`]
      : []);
};

const twice = (values: readonly string[]): readonly string[] => [
  ...new Set(values.filter((value, i) => values.indexOf(value) !== i)),
];

const spot = listOf(SHARE, 2, 2);

const workShape = record<WorkFile>(
  {
    title: text,
    detailOf: text,
    kind: oneOf('miniature', 'abstract'),
    date: text,
    place: text,
    medium: text,
    dimensions: text,
    size: record<NonNullable<WorkFile['size']>>({ width: MILLIMETRES, height: MILLIMETRES }),
    note: text,
    description: text,
    standIn: record<StandIn>(
      { painter: text, museum: text, accession: text, url: webAddress, licence: oneOf('CC0') },
      ['painter'],
    ),
    crop: both(listOf(SHARE, 4, 4), sensibleCrop),
    colours: both(record<ColoursFile>({ page: colour, paint: colour, name: colour, ink: colour }, ['paint']), readableInk),
    letters: record<LetterSpots>({ zoom: numberFrom(2, 14), left: spot, right: spot }),
    pigments: listOf(record<Pigment>({ name: text, hex: colour }), 3, 6),
  },
  ['detailOf', 'kind', 'place', 'medium', 'dimensions', 'size', 'note', 'description', 'standIn', 'crop', 'colours', 'letters', 'pigments'],
);

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const slug = matching(SLUG, 'small letters, digits and single hyphens, such as "tiger-hunt"');

/** A name that is safe as a folder and in an address. */
export const isSlug = (value: unknown): value is string => typeof value === 'string' && SLUG.test(value);

const namedOnce: Check = (value) =>
  twice(itemsOf(value).filter(isSlug)).map((name) => `"order" names "${name}" more than once.`);

const siteShape = record<Site>({
  url: folderAddress,
  name: text,
  nameUrdu: text,
  description: text,
  listed: yesOrNo,
  contact: record<Site['contact']>({
    email: orNull(matching(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'an e-mail address or null')),
    instagram: orNull(text),
  }),
  about: listOf(text, 1, 20),
  order: both(listOf(slug, 1, 500), namedOnce),
});

/** Everything that keeps a work.json from being used. */
export const workErrors = (value: unknown): readonly string[] => workShape(value, '');

/** Everything that keeps site.json from being used. */
export const siteErrors = (value: unknown): readonly string[] => siteShape(value, '');

const isOutside = ([x, y]: Point, [left, top, right, bottom]: Box): boolean =>
  x < left || x > right || y < top || y > bottom;

function sizeWarnings({ size }: WorkFile, picture: Size): readonly string[] {
  if (!size) return [];
  const written = size.height / size.width;
  const real = picture.height / picture.width;
  if (Math.abs(written / real - 1) <= SIZE_TOLERANCE) return [];
  return [
    `"size" gives a height of ${written.toFixed(2)} times the width, but the shown picture has ${real.toFixed(2)}. "Life size" will be wrong.`,
  ];
}

const longWords = (work: WorkFile): readonly string[] =>
  (['title', 'note'] as const).flatMap((field) => {
    const { length } = work[field] ?? '';
    const most = MOST[field];
    return length > most ? [`"${field}" has ${length} characters. On a phone more than ${most} run into the painting.`] : [];
  });

/** Things that can be used but are probably not meant. `picture` is the size of the shown part. */
export function workWarnings(work: WorkFile, picture: Size): readonly string[] {
  const { crop: shown = [0, 0, 1, 1], letters, pigments = [] } = work;
  const sides = (['left', 'right'] as const).filter((side) => letters && isOutside(letters[side], shown));
  return [
    ...sides.map((side) => `"letters ${side}" lies outside "crop", so that word shows a part nobody sees in the painting.`),
    ...sizeWarnings(work, picture),
    ...longWords(work),
    ...twice(pigments.map(({ name }) => name)).map((name) => `"pigments" has "${name}" more than once.`),
  ];
}
