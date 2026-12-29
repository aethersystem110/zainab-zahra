import { execFile } from 'node:child_process';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { chroma, contrast, hexToRgb, mix, rgbToLab } from '../../scripts/lib/colour.ts';
import type { Lab } from '../../scripts/lib/colour.ts';
import type { Pixels } from '../../scripts/lib/pixels.ts';
import { cardWidth, tidyPoint } from '../../scripts/lib/choose.ts';
import { asLines, draftFrom, draftIn, toAddByHand } from '../../scripts/lib/suggest-draft.ts';
import {
  bestLetters, candidatesIn, clearOf, dotsIn, fieldOf, lettersAt, pickApart, scoreSpot,
} from '../../scripts/lib/suggest-letters.ts';
import type { Dots, Search, Side, Spot } from '../../scripts/lib/suggest-letters.ts';
import { COLOUR_WORDS, namesFor } from '../../scripts/lib/suggest-names.ts';
import {
  apartness, coloursFrom, edgePixels, inkOn, paintFor, pigmentsFrom, quiet, samplePixels, swatchesOf, toHex, turnBetween,
} from '../../scripts/lib/suggest-palette.ts';
import { drawSheet } from '../../scripts/lib/suggest-sheet.ts';
import type { Rect } from '../../scripts/lib/windows.ts';
import { readWords } from '../../scripts/lib/words.ts';

const words = await readWords(join(import.meta.dirname, '../../assets'));
const lab = (hex: string): Lab => rgbToLab(hexToRgb(hex));

/** A picture in memory: `at` tells the colour of every pixel. */
function paint(width: number, height: number, at: (x: number, y: number) => string): Pixels {
  const data = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i++) data.set(hexToRgb(at(i % width, Math.floor(i / width))), i * 3);
  return { data, width, height };
}

const all = ({ width, height }: Pixels): Rect => ({ left: 0, top: 0, width, height });
const swatchesIn = (picture: Pixels) => swatchesOf(samplePixels(picture, all(picture)));
const edgesOf = (picture: Pixels) => swatchesOf(edgePixels(picture, all(picture)));

const PAGE = '#93c08f';
const RED = '#d9502a';
const GOLD = '#e6b83c';
const BLUE = '#28397e';

describe('the names of colours', () => {
  it.each([
    ['#d1411e', 'bright red'], ['#6b96c1', 'sky blue'], ['#5d798e', 'grey blue'], ['#252326', 'black'], ['#dddbcc', 'cream'],
    ['#6e6903', 'olive green'], ['#e39f4a', 'golden orange'], ['#f0cf42', 'bright yellow'], ['#28397e', 'deep blue'],
  ])('calls %s %s', (hex, name) => {
    expect(namesFor([lab(hex)])).toEqual([name]);
  });

  it('finds no hue in a grey', () => {
    for (const hex of ['#303030', '#2f2e2c', '#6e6d67', '#716f70', '#a4a4a4']) expect(namesFor([lab(hex)])[0]).toMatch(/^(dark |pale )?grey$/);
  });

  it('gives every colour of a painting its own word, and each word to the colour it fits best', () => {
    expect(namesFor(['#a4a4a4', '#4e4e4e', '#7b7b7b', '#303030'].map(lab))).toEqual(['pale grey', 'dark grey', 'grey', 'black']);
    expect(new Set(namesFor([RED, RED, RED].map(lab))).size).toBe(3);
    expect(() => namesFor([RED, ...COLOUR_WORDS.map(() => RED)].map(lab))).toThrow(/There are only \d+ colour words, not \d+\./);
  });

  it('never claims to know the pigment', () => {
    const pigments = /vermilion|ultramarine|indigo|ochre|umber|sienna|lapis|malachite|azurite|cinnabar|carmine|crimson|madder|saffron|cobalt|cadmium|orpiment|verdigris|lead|gold(?!en)/;
    expect(COLOUR_WORDS.filter((word) => pigments.test(word))).toEqual([]);
  });
});

describe('the colours of a painting', () => {
  // Red and blue halves with the grain of paper, and a few specks of gold.
  const grain = (hex: string, x: number, y: number): string =>
    toHex(mix(hexToRgb(hex), hexToRgb((x * 7 + y * 13) % 5 === 0 ? '#000000' : '#808080'), ((x * 31 + y * 17) % 7) / 40));
  const halves = paint(120, 100, (x, y) => (x === 60 && y < 4 ? GOLD : grain(x < 60 ? RED : BLUE, x, y)));

  it('are single pixels of it, never a mixture', () => {
    const present = new Set(samplePixels(halves, all(halves)).map(toHex));
    const swatches = swatchesIn(halves);
    expect(swatches.length).toBeGreaterThan(1);
    for (const { rgb } of swatches) expect(present).toContain(toHex(rgb));
  });

  it('leave out specks and count areas', () => {
    const plain = paint(100, 100, (x, y) => (x + y === 0 ? GOLD : x < 75 ? RED : BLUE));
    expect(swatchesIn(plain).map(({ rgb, share }) => [toHex(rgb), Math.round(share * 100)])).toEqual([[RED, 75], [BLUE, 25]]);
  });

  it('are looked for in the given part only', () => {
    const part = { left: 70, top: 20, width: 40, height: 60 };
    const plain = paint(120, 100, (x) => (x < 60 ? RED : BLUE));
    expect(new Set(samplePixels(plain, part).map(toHex))).toEqual(new Set([BLUE]));
    expect(samplePixels(plain, part, 100).length).toBeLessThanOrEqual(100);
  });

  it('at the edges come from a strip along all four sides', () => {
    const framed = paint(100, 100, (x, y) => (Math.min(x, y, 99 - x, 99 - y) < 8 ? PAGE : RED));
    expect(new Set(edgePixels(framed, all(framed)).map(toHex))).toEqual(new Set([PAGE]));
  });

  it('turn into a few pigments that are far apart and have different names', () => {
    const stripes = [RED, GOLD, BLUE, PAGE, '#dddbcc', '#252326', '#d5532f'];
    const picture = paint(140, 60, (x) => stripes[Math.floor(x / 20)] ?? RED);
    const pigments = pigmentsFrom(swatchesIn(picture));
    expect(pigments).toHaveLength(5);
    expect(new Set(pigments.map(({ name }) => name)).size).toBe(5);
    expect(stripes).toEqual(expect.arrayContaining(pigments.map(({ hex }) => hex)));
    pigments.forEach(({ hex }, i) => {
      for (const other of pigments.slice(i + 1)) expect(apartness(lab(hex), lab(other.hex))).toBeGreaterThan(0.11);
    });
    expect(pigmentsFrom(swatchesIn(picture), 3)).toHaveLength(3);
  });

  it('stay few when the painting has few: two reds that look alike count once', () => {
    const picture = paint(120, 60, (x) => (x < 50 ? RED : x < 80 ? '#d5532f' : BLUE));
    const pigments = pigmentsFrom(swatchesIn(picture));
    expect(pigments).toHaveLength(2);
    expect(pigments.map(({ hex }) => hex)).toContain(BLUE);
  });

  it('measures the turn between two hues the short way round', () => {
    expect(turnBetween([0.5, 0.1, 0.01], [0.5, 0.1, -0.01])).toBeCloseTo(11.42, 1);
    expect(turnBetween([0.5, -0.1, 0.001], [0.5, -0.1, -0.001])).toBeLessThan(2);
  });
});

describe('the colours of a page', () => {
  it('take the page from the ground of the painting and the name from what stands out', () => {
    const portrait = paint(100, 140, (x, y) => (x > 30 && x < 70 && y > 30 ? (y % 2 ? RED : '#c8472a') : PAGE));
    const { page, paint: thrown, name, ink } = coloursFrom(swatchesIn(portrait), edgesOf(portrait));
    expect(thrown).toBe(PAGE);
    expect(page).toBe(toHex(quiet(lab(PAGE))));
    expect(apartness(lab(name), lab(RED))).toBeLessThan(0.06);
    expect(contrast(ink, page)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['#c14020', '#ffffff', '#000000', '#7a7a7a'])('give a painting that is all %s a name that can be seen', (only) => {
    const plain = paint(60, 80, () => only);
    const { page, name, ink } = coloursFrom(swatchesIn(plain), edgesOf(plain));
    expect(page).toBe(toHex(quiet(lab(only))));
    expect(clearOf(lab(name), lab(page))).toBeGreaterThan(0.95);
    expect(name).not.toBe(ink);
  });

  it.each([['#7c8d9d', '#b54c50'], ['#ba979b', '#9e4f4b']])('on %s take a name that differs mostly in its hue, %s', (ground, red) => {
    const portrait = paint(100, 140, (x, y) => (x > 30 && x < 70 && y > 30 ? red : ground));
    expect(coloursFrom(swatchesIn(portrait), edgesOf(portrait))).toMatchObject({ paint: ground, name: red });
  });

  it('are quiet: every page is light and pale, whatever the painting, and keeps the hue of its paint', () => {
    for (const colour of [RED, GOLD, BLUE, PAGE, '#2c3c44', '#101010', '#f7f3ea', '#0d1b26', '#4f8f6b']) {
      const page = rgbToLab(quiet(lab(colour)));
      expect(page[0], colour).toBeGreaterThan(0.87);
      expect(chroma(page), colour).toBeLessThan(0.05);
      if (chroma(lab(colour)) > 0.05) expect(turnBetween(page, lab(colour)), colour).toBeLessThan(35);
    }
  });

  it('take the paint from the painting when only the page was written down, and make one up where it has none like it', () => {
    const picture = paint(120, 60, (x) => (x < 50 ? RED : x < 80 ? BLUE : '#f1ecd9'));
    const swatches = swatchesIn(picture);
    expect(paintFor(rgbToLab(quiet(lab(RED))), swatches)).toBe(RED);
    // so dark a blue would pass for ink, so it is thrown a little lighter
    const blue = lab(paintFor(rgbToLab(quiet(lab(BLUE))), swatches));
    expect(blue[0]).toBeCloseTo(0.5, 2);
    expect(turnBetween(blue, lab(BLUE))).toBeLessThan(4);
    const green = rgbToLab(quiet(lab('#3f8f4b')));
    const made = lab(paintFor(green, swatches));
    // even for a dark page that somebody chose, the paint is no ink
    expect(lab(paintFor(lab('#101a14'), swatches))[0]).toBeGreaterThan(0.45);
    expect(made[0]).toBeLessThan(green[0] - 0.1);
    expect(turnBetween(made, green)).toBeLessThan(8);
  });

  it('put no hue into the ink of a page that has none', () => {
    for (const page of ['#000000', '#7a7a7a', '#ffffff']) expect(chroma(lab(inkOn(lab(page))))).toBeLessThan(0.004);
    expect(chroma(lab(inkOn(lab(PAGE))))).toBeGreaterThan(0.01);
  });

  it.each(['#000000', '#ffffff', '#767676', '#8a7fd0', '#cf3f1f', '#b9472f', '#e8d9b8', '#33211b'])('find an ink for %s', (page) => {
    expect(contrast(inkOn(lab(page)), page)).toBeGreaterThanOrEqual(4.5);
  });

  it('say so when there is nothing to pick from', () => {
    expect(() => coloursFrom([], [])).toThrow(/too small or too uneven/);
  });
});

/** The page colour on the left, flat red in the middle, stripes of red and gold on the right. */
const PICTURE = paint(240, 300, (x) => (x < 80 ? PAGE : x < 160 || x % 8 < 4 ? RED : GOLD));
const CARD = 340;
const wordsFor = (side: Side): readonly Dots[] => [dotsIn(words, side, 'latin', 1.25), dotsIn(words, side, 'urdu', 1.25)];
const SEARCH: Search = {
  field: fieldOf(PICTURE, { page: PAGE }), words: { left: wordsFor('left'), right: wordsFor('right') }, source: 2400, card: CARD,
};

describe('a spot for the letters', () => {
  const [vanishing, flat, striped] = [1 / 6, 0.5, 5 / 6].map((x) => scoreSpot(SEARCH, 'left', [x, 0.5], 7));

  it('is clear where the painting stands out from the page, more and more the less it looks like it', () => {
    const shares = [0, 0.1, 0.2, 0.3, 0.45, 0.6, 1].map((share) => clearOf(rgbToLab(mix(hexToRgb(PAGE), hexToRgb(RED), share)), lab(PAGE)));
    expect(shares).toEqual(shares.toSorted((one, two) => one - two));
    expect([shares[0], shares.at(-1)]).toEqual([0, 1]);
  });

  it('is better in one colour than in stripes, which thin letters fall apart in, and useless in the page colour', () => {
    expect(flat!.total).toBeGreaterThan(striped!.total);
    expect(striped!.richness).toBeGreaterThan(flat!.richness);
    expect(flat!.clear).toBe(1);
    expect(vanishing!.clear).toBeLessThan(0.01);
    expect(vanishing!.total).toBeLessThan(0.1);
  });

  it('loses when the word reaches past the painting', () => {
    const outside = scoreSpot(SEARCH, 'left', [0.995, 0.5], 7);
    expect(outside.inside).toBeLessThan(0.7);
    expect(outside.total).toBeLessThan(flat!.total / 3);
  });

  it('loses when the painting has too few pixels for it', () => {
    const soft = scoreSpot({ ...SEARCH, source: 200 }, 'left', [5 / 6, 0.5], 7);
    expect(soft.sharpness).toBeCloseTo(200 / (7 * CARD), 6);
    expect(soft.total).toBeLessThan(striped!.total * 0.7);
  });

  it('is measured where the letters are, around their middle', () => {
    for (const side of ['left', 'right'] as const)
      for (const { x, y } of wordsFor(side)) {
        expect(x.length).toBeGreaterThan(120);
        const [left, right] = [Math.min(...x), Math.max(...x)];
        expect(right - left).toBeGreaterThan(0.25);
        expect(right - left).toBeLessThan(0.7);
        expect(Math.abs(left + right)).toBeLessThan(0.08);
        expect(Math.abs(Math.min(...y) + Math.max(...y))).toBeLessThan(0.08);
      }
  });
});

describe('the best spots', () => {
  const spot = (x: number, y: number, total: number): Spot => ({ at: [x, y], score: { ...scoreSpot(SEARCH, 'left', [0.5, 0.5], 7), total } });
  const square = { width: 100, height: 100 };

  it('are chosen from an even grid over the painting', () => {
    const grid = candidatesIn({ width: 200, height: 300 });
    expect(grid).toHaveLength(36 * 54);
    expect(grid[0]).toEqual([0.5 / 36, 0.5 / 54]);
    expect(grid.flat().every((share) => share > 0 && share < 1)).toBe(true);
  });

  it('lie apart from each other and from those to avoid, best first', () => {
    const spots = [spot(0.2, 0.5, 0.3), spot(0.5, 0.5, 0.9), spot(0.52, 0.5, 0.8), spot(0.8, 0.5, 0.7), spot(0.5, 0.2, 0.6)];
    const places = (found: readonly Spot[]) => found.map(({ at }) => at);
    expect(places(pickApart(spots, 3, 0.1, square))).toEqual([[0.5, 0.5], [0.8, 0.5], [0.5, 0.2]]);
    expect(places(pickApart(spots, 2, 0.1, square, [[0.5, 0.5]]))).toEqual([[0.8, 0.5], [0.5, 0.2]]);
    expect(spots[0]!.at, 'the given list keeps its order').toEqual([0.2, 0.5]);
  });

  it('lie where the painting has one strong colour, and the two words do not show the same place', () => {
    const { left, right } = lettersAt(SEARCH, 9);
    expect(left).toHaveLength(3);
    expect(left[0]!.at[0]).toBeGreaterThan(1 / 3);
    expect(left[0]!.at[0]).toBeLessThan(2 / 3);
    const [one, two] = [left[0]!.at, right[0]!.at];
    expect(Math.hypot(one[0] - two[0], (one[1] - two[1]) * 1.25 * 1.6)).toBeGreaterThan(0.75 / 9);
  });

  it('come with the enlargement that suits both words', () => {
    expect([3, 9]).toContain(bestLetters(SEARCH, [3, 9]).zoom);
    expect(bestLetters(SEARCH, [14]).zoom).toBe(14);
    expect(() => bestLetters(SEARCH, [])).toThrow(/No enlargement/);
  });
});

describe('an unfinished work.json', () => {
  const colours = { page: PAGE, paint: BLUE, name: RED, ink: '#1b2a1c' };

  it('may miss anything, and may hold fields that are not needed here', () => {
    expect(draftFrom({})).toEqual({});
    expect(draftFrom({ title: 7, colours, crop: [0, 0.1, 0.9, 1] })).toEqual({ colours, crop: [0, 0.1, 0.9, 1] });
  });

  it('may start with the invisible mark of some Windows editors, as for the build', () => {
    expect(draftIn('\uFEFF{ "title": "Blue garden", "crop": [0, 0.1, 0.9, 1] }')).toEqual({ crop: [0, 0.1, 0.9, 1] });
    expect(() => draftIn('{ "title": "Blue garden", }')).toThrow(/JSON/);
  });

  it('says what to add when there are fewer pigments than the build wants', () => {
    const pigments = [{ name: 'black', hex: '#000000' }, { name: 'white', hex: '#ffffff' }];
    expect(toAddByHand(pigments)).toBe('"pigments" needs at least 3 colours and has only 2. Add 1 by hand.');
    expect(toAddByHand(pigments.slice(1))).toMatch(/has only 1\. Add 2 by hand/);
    expect(toAddByHand([...pigments, { name: 'grey', hex: '#808080' }])).toBe('');
  });

  it.each([
    [{ colours: { ...colours, ink: 'black' } }, /"colours ink" must be a colour such as/],
    [{ colours: { page: PAGE } }, /"colours name" is missing/],
    [{ letters: { zoom: 40, left: [0, 0], right: [1, 1] } }, /"letters zoom" must be a number from 2 to 14/],
    [{ crop: [0.9, 0, 0.1, 1] }, /"crop" must go from left to right/],
    [['a list'], /curly brackets/],
  ])('is refused in plain words: %j', (value, reason) => {
    expect(() => draftFrom(value)).toThrow(reason);
  });

  it('gets lines that can be pasted as they are', () => {
    const lines = {
      colours, letters: { zoom: 5, left: tidyPoint([0.12345, 0.5]), right: tidyPoint([1 / 3, 2 / 3]) }, pigments: [{ name: 'bright red', hex: RED }],
    };
    expect(JSON.parse(`{${asLines(lines)}}`)).toEqual(lines);
    expect(lines.letters.left).toEqual([0.123, 0.5]);
    expect(asLines(lines).split('\n')).toEqual([
      `  "colours": { "page": "#93c08f", "paint": "${BLUE}", "name": "#d9502a", "ink": "#1b2a1c" },`,
      '  "letters": { "zoom": 5, "left": [0.123, 0.5], "right": [0.333, 0.667] },',
      '  "pigments": [', '    { "name": "bright red", "hex": "#d9502a" }', '  ]',
    ]);
  });
});

describe('the sheet to judge by', () => {
  it('shows the spots inside her name on the page colour', async () => {
    const cells = (['left', 'right'] as const).map((side) => ({ side, at: [5 / 6, 0.5] as const, zoom: 7, mark: 'L1', caption: `${side} <1> & more` }));
    const source = { picture: PICTURE, shown: all(PICTURE), card: cardWidth(all(PICTURE)), colours: { page: PAGE, paint: PAGE, name: BLUE, ink: '#1b2a1c' }, pigments: [{ name: 'bright red', hex: RED }], cells };
    const { data, info } = await sharp(await drawSheet(source, words)).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([1880, 1010, 3]);
    const colourAt = (x: number, y: number): Lab => rgbToLab([data[(y * info.width + x) * 3]!, data[(y * info.width + x) * 3 + 1]!, data[(y * info.width + x) * 3 + 2]!]);
    expect(apartness(colourAt(1870, 1000), lab(PAGE))).toBeLessThan(0.02);
    // A row through the middle of the first Latin word: most of what is not page is red or gold.
    const row = Array.from({ length: 460 }, (_, i) => colourAt(400 + i, 140)).filter((colour) => apartness(colour, lab(PAGE)) > 0.1);
    const painted = row.filter((colour) => Math.min(apartness(colour, lab(RED)), apartness(colour, lab(GOLD))) < 0.12);
    expect(row.length).toBeGreaterThan(40);
    expect(painted.length / row.length).toBeGreaterThan(0.5);
  });
});

describe('the command', () => {
  const run = (...options: readonly string[]): Promise<{ readonly code: unknown; readonly out: string; readonly errors: string }> =>
    new Promise((done) => {
      execFile(process.execPath, [join(import.meta.dirname, '../../scripts/suggest.ts'), ...options],
        (error, out, errors) => done({ code: error?.code ?? 0, out, errors }));
    });

  it('explains itself and names a slip in plain words', async () => {
    const [help, nobody, faraway, unknown] = await Promise.all([run('--help'), run(), run('tiger-hunt', '--zoom', '99'), run('no-such-painting')]);
    expect(help.code).toBe(0);
    expect(help.out).toContain('node scripts/suggest.ts <slug>');
    expect([nobody.code, faraway.code, unknown.code]).toEqual([1, 1, 1]);
    expect(nobody.errors).toMatch(/Name one folder of content\/works/);
    expect(faraway.errors).toMatch(/--zoom must be a number from 2 to 14, not "99"/);
    expect(unknown.errors.trim()).toBe('There is no content/works/no-such-painting/painting.jpg.');
  });
});
