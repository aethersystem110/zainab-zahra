import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildArt } from '../../scripts/lib/build.ts';
import type { BuildReport } from '../../scripts/lib/build.ts';
import { OG_BYTES } from '../../scripts/lib/og.ts';
import { workErrors } from '../../scripts/lib/rules.ts';
import { SEED_H, SEED_W } from '../../src/core/types.ts';
import type { Manifest, WorkFile } from '../../src/core/types.ts';

const assets = join(import.meta.dirname, '../../assets');
const PAINTING = { width: 1000, height: 1400 };

const WORK: WorkFile = {
  title: 'Test sheet',
  kind: 'abstract',
  date: '2026',
  crop: [0.1, 0, 0.9, 1],
  colours: { page: '#c96a33', name: '#4f8cc4', ink: '#24120a' },
  letters: { zoom: 5, left: [0.02, 0.5], right: [0.5, 0.5] },
  pigments: [
    { name: 'orange', hex: '#c96a33' },
    { name: 'blue', hex: '#4f8cc4' },
    { name: 'white', hex: '#efe9dc' },
  ],
};

/** Blue on the left, orange on the right, with a fine grid of dark lines. */
function paint(): Promise<Buffer> {
  const { width, height } = PAINTING;
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const [x, y] = [i % width, Math.floor(i / width)];
    const line = x % 40 < 2 || y % 40 < 2;
    data.set(line ? [30, 20, 25] : x < width / 2 ? [70, 130, 200] : [205, 110, 50], i * 3);
  }
  return sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
}

let root: string;
let picture: Buffer;

async function writeContent(name: string, works: Readonly<Record<string, object>>, order: readonly string[]): Promise<string> {
  const folder = join(root, name);
  await rm(folder, { recursive: true, force: true });
  for (const [slug, work] of Object.entries(works)) {
    await mkdir(join(folder, 'works', slug), { recursive: true });
    await writeFile(join(folder, 'works', slug, 'work.json'), JSON.stringify(work));
    await writeFile(join(folder, 'works', slug, 'painting.jpg'), picture);
  }
  await writeFile(join(folder, 'site.json'), JSON.stringify({
    url: 'https://example.org/art/', name: 'Z', nameUrdu: 'ز', description: 'Paintings.', listed: false,
    contact: { email: null, instagram: null }, about: ['Text.'], order,
  }));
  return folder;
}

const run = (content: string, out: string): Promise<BuildReport> => buildArt({ content, out: join(root, out), assets });
const manifestOf = async (out: string): Promise<Manifest> =>
  JSON.parse(await readFile(join(root, out, 'src/generated/manifest.json'), 'utf8')) as Manifest;
const errorsOf = (report: BuildReport): readonly string[] =>
  report.problems.filter(({ level }) => level === 'error').map(({ file, text }) => `${file}: ${text}`);

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'zz-build-'));
  picture = await paint();
});
afterAll(() => rm(root, { recursive: true, force: true }));

describe('a build', () => {
  it('writes the pictures and a manifest that agrees with them', async () => {
    const content = await writeContent('good', { one: WORK, two: { ...WORK, crop: undefined } }, ['one', 'two']);
    const report = await run(content, 'good-out');
    expect(errorsOf(report)).toEqual([]);
    expect(report.made).toEqual(['one', 'two']);

    const { works } = await manifestOf('good-out');
    expect(works.map(({ slug }) => slug)).toEqual(['one', 'two']);
    const [one, two] = works;
    if (!one || !two) throw new Error('two works expected');
    expect(one).not.toHaveProperty('crop');
    expect(one.title).toBe(WORK.title);
    expect(one.files).toEqual({
      card: 'art/one/card.webp', small: 'art/one/small.webp', letters: 'art/one/letters.webp', full: 'art/one/full.webp', og: 'art/one/og.jpg',
    });
    expect(one.aspect).toBeCloseTo(1400 / 800, 5);
    expect(one.cardPixels).toEqual([686, 1200]);
    expect(one.smallPixels).toEqual([514, 900]);
    expect(one.fullPixels).toEqual([800, 1400]);
    expect(two.aspect).toBeCloseTo(1.4, 5);
    expect(Buffer.from(one.seed, 'base64')).toHaveLength(SEED_W * SEED_H * 3);

    const art = join(root, 'good-out/public');
    const sizeOf = async (file: string): Promise<readonly [number, number]> => {
      const { width, height } = await sharp(join(art, file)).metadata();
      return [width, height];
    };
    expect(await sizeOf(one.files.card)).toEqual(one.cardPixels);
    expect(await sizeOf(one.files.small)).toEqual(one.smallPixels);
    expect(await sizeOf(one.files.full)).toEqual(one.fullPixels);
    // 3 / 5 and 1.5 / 5 of the shown width of 800.
    expect(await sizeOf(one.files.letters)).toEqual([480, 480]);
    expect(await sizeOf(one.files.og)).toEqual([1200, 630]);
    expect((await stat(join(art, one.files.og))).size).toBeLessThanOrEqual(OG_BYTES);
    expect(await readFile(join(art, 'art/og.jpg'))).toEqual(await readFile(join(art, one.files.og)));
    expect(await readdir(join(root, 'good-out/.cache'))).toEqual(['art.json']);
  });

  it('puts the left word on top in letters.webp and says where its spot is', async () => {
    const work = (await manifestOf('good-out')).works[0];
    if (!work) throw new Error('a work expected');
    expect(work.letters.zoom).toBe(5);
    expect(work.letters.left).toEqual({ u: expect.closeTo(20 / 480, 4), v: 0.5, w: 0.6, h: 0.3 });
    expect(work.letters.right).toEqual({ u: 0.5, v: 0.5, w: 0.6, h: 0.3 });
    const { data, info } = await sharp(join(root, 'good-out/public', work.files.letters)).raw().toBuffer({ resolveWithObject: true });
    const redAt = (x: number, y: number): number => data[(y * info.width + x) * info.channels] ?? 0;
    // The left word looks at the blue edge, the right word at the middle where blue meets orange.
    expect(redAt(430, 110)).toBeLessThan(120);
    expect(redAt(430, 240 + 110)).toBeGreaterThan(160);
  });

  it('makes only what changed', async () => {
    const works = { one: WORK, two: { ...WORK, crop: undefined } };
    const content = await writeContent('good', works, ['one', 'two']);
    const written = async (): Promise<readonly number[]> => {
      const files = ['src/generated/manifest.json', 'public/art/og.jpg', 'public/art/one/card.webp'];
      return Promise.all(files.map(async (file) => (await stat(join(root, 'good-out', file))).mtimeMs));
    };
    const before = await written();
    const again = await run(content, 'good-out');
    expect([again.made, again.kept]).toEqual([[], ['one', 'two']]);
    expect(await written()).toEqual(before);

    await writeFile(join(content, 'works/two/work.json'), JSON.stringify({ ...works.two, title: 'New title' }));
    const third = await run(content, 'good-out');
    expect([third.made, third.kept]).toEqual([['two'], ['one']]);
    expect((await manifestOf('good-out')).works[1]?.title).toBe('New title');

    await rm(join(root, 'good-out/public/art/one/full.webp'));
    expect((await run(content, 'good-out')).made).toEqual(['one']);
  });

  it('makes everything again when its memory is damaged, and says so', async () => {
    const content = await writeContent('memory', { one: WORK }, ['one']);
    await run(content, 'memory-out');
    await writeFile(join(root, 'memory-out/.cache/art.json'), '{ "one": ');
    const report = await run(content, 'memory-out');
    expect(report.made).toEqual(['one']);
    expect(report.problems).toContainEqual({
      level: 'warning', file: expect.stringContaining('art.json') as string, text: expect.stringContaining('damaged') as string,
    });
    expect((await run(content, 'memory-out')).kept).toEqual(['one']);
  });

  it('makes a work again when its place in the order changes, because the script of her name does', async () => {
    const content = await writeContent('good', { one: WORK, two: WORK }, ['two', 'one']);
    const report = await run(content, 'good-out');
    expect(report.made).toEqual(['two', 'one']);
    const art = join(root, 'good-out/public/art');
    expect(await readFile(join(art, 'og.jpg'))).toEqual(await readFile(join(art, 'two/og.jpg')));
  });

  it('removes the pictures of works that are gone and nothing else', async () => {
    const art = join(root, 'good-out/public/art');
    await mkdir(join(art, 'not-ours'), { recursive: true });
    await writeFile(join(art, 'not-ours/notes.txt'), 'keep');
    await writeFile(join(art, 'loose.txt'), 'keep');
    await mkdir(join(art, 'empty'));
    const content = await writeContent('good', { one: WORK }, ['one']);
    const report = await run(content, 'good-out');
    expect(report.removed).toEqual(['two']);
    expect(report.problems.map(({ file }) => file)).toContainEqual(expect.stringContaining('not-ours'));
    expect((await readdir(art)).toSorted()).toEqual(['empty', 'loose.txt', 'not-ours', 'og.jpg', 'one']);
  });
});

describe('a work of which only the facts are written down', () => {
  const FACTS = { title: 'Blue garden', kind: 'abstract', date: '2026' } as const;
  /** Looking for good letters takes about a second for each painting, and longer on a small computer. */
  const PATIENCE = 30_000;

  it('gets its colours, letters and pigments from the painting, the same ones for the same painting', async () => {
    const content = await writeContent('open', { one: FACTS, two: FACTS }, ['one', 'two']);
    const report = await run(content, 'open-out');
    expect(errorsOf(report)).toEqual([]);
    expect(report.chosen).toEqual(['one', 'two']);
    const [one, two] = (await manifestOf('open-out')).works;
    expect(one).toMatchObject({ slug: 'one', ...FACTS });
    const { colours, letters, pigments } = one!;
    expect(two).toMatchObject({ slug: 'two', colours, letters, pigments });
    expect(workErrors({ ...FACTS, colours })).toEqual([]);
    expect(letters.zoom).toBeGreaterThanOrEqual(2);
    expect(pigments.length).toBeGreaterThan(0);
    for (const { hex } of pigments) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    // Both pages have the same colour now, and that is worth a warning.
    expect(report.problems.filter(({ text }) => text.startsWith('one and two follow each other'))).toEqual([
      expect.objectContaining({ level: 'warning', file: expect.stringMatching(/site\.json$/) }),
    ]);
  }, PATIENCE);

  it('keeps what is written down and fills in only the rest', async () => {
    const { colours } = WORK;
    const pigments = [...WORK.pigments!.slice(1), { name: 'black', hex: '#1e1419' }];
    const content = await writeContent('half', { garden: { ...FACTS, colours, pigments } }, ['garden']);
    expect(errorsOf(await run(content, 'half-out'))).toEqual([]);
    expect((await manifestOf('half-out')).works[0]).toMatchObject({ colours, pigments, letters: { zoom: expect.any(Number) } });
  }, PATIENCE);

  it('gets no dab in the colour of the page when its ground is flat, and says so', async () => {
    const report = await run(await writeContent('dabs', { one: WORK }, ['one']), 'dabs-out');
    expect((await manifestOf('dabs-out')).works[0]!.pigments).toEqual(WORK.pigments!.slice(1));
    expect(report.problems).toContainEqual({
      level: 'warning', file: expect.stringMatching(/one\/work\.json$/), text: expect.stringMatching(/^"orange" gets no dab/),
    });
  });

  it('is not mentioned when nothing had to be chosen', async () => {
    const content = await writeContent('all', { one: WORK }, ['one']);
    expect((await run(content, 'all-out')).chosen).toEqual([]);
  });
});

describe('a build that cannot work', () => {
  it('lists every problem with its file and writes nothing', async () => {
    const content = await writeContent('bad', { one: { ...WORK, title: '' }, two: WORK, spare: WORK }, ['one', 'two', 'three']);
    await writeFile(join(content, 'works/two/work.json'), '{ "title": "x", }');
    await rm(join(content, 'works/two/painting.jpg'));
    const report = await run(content, 'bad-out');
    const errors = errorsOf(report).join('\n');
    expect(errors).toMatch(/works\/one\/work\.json: "title" is empty/);
    expect(errors).toMatch(/works\/two\/work\.json: Take away the comma in line 1/);
    expect(errors).toMatch(/works\/two\/painting\.jpg: .*missing/);
    expect(errors).toMatch(/works\/three.*order/);
    expect(report.problems.filter(({ level }) => level === 'warning')).toEqual(
      expect.arrayContaining([expect.objectContaining({ file: expect.stringContaining('works/spare') as string })]),
    );
    await expect(stat(join(root, 'bad-out'))).rejects.toThrow('ENOENT');
  });

  it('still looks at the works when site.json is broken', async () => {
    const content = await writeContent('broken', { one: { ...WORK, kind: 'oil' } }, ['one']);
    await writeFile(join(content, 'site.json'), 'nothing');
    const errors = errorsOf(await run(content, 'broken-out')).join('\n');
    expect(errors).toMatch(/site\.json: Line 1 has words without quotes: nothing\./);
    expect(errors).toMatch(/one\/work\.json: "kind"/);
  });

  it('refuses a painting that is too small and warns about one that is only just large enough', async () => {
    const content = await writeContent('small', { one: WORK, two: WORK }, ['one', 'two']);
    await writeFile(join(content, 'works/one/painting.jpg'), await sharp(picture).resize(600).jpeg().toBuffer());
    const report = await run(content, 'small-out');
    expect(errorsOf(report)).toEqual([expect.stringMatching(/one\/painting\.jpg: .*600 x 840.*1200/)]);
    expect(report.problems).toContainEqual({
      level: 'warning', file: expect.stringContaining('two/painting.jpg') as string, text: expect.stringContaining('2400') as string,
    });
  });

  it('leaves the earlier pictures alone when a painting turns out to be damaged', async () => {
    const content = await writeContent('hurt', { one: WORK, two: WORK }, ['one', 'two']);
    expect(errorsOf(await run(content, 'hurt-out'))).toEqual([]);
    const before = await readFile(join(root, 'hurt-out/src/generated/manifest.json'), 'utf8');
    const card = await readFile(join(root, 'hurt-out/public/art/one/card.webp'));

    await writeFile(join(content, 'works/one/work.json'), JSON.stringify({ ...WORK, crop: [0, 0, 1, 0.5] }));
    await writeFile(join(content, 'works/two/painting.jpg'), picture.subarray(0, picture.length / 3));
    const report = await run(content, 'hurt-out');
    expect(errorsOf(report)).toEqual([expect.stringMatching(/two\/painting\.jpg: /)]);
    expect(await readFile(join(root, 'hurt-out/src/generated/manifest.json'), 'utf8')).toBe(before);
    expect(await readFile(join(root, 'hurt-out/public/art/one/card.webp'))).toEqual(card);
    expect(await readdir(join(root, 'hurt-out/.cache'))).toEqual(['art.json']);
  });
});

describe('a site that search engines may list', () => {
  it('is worth a warning while museum paintings stand in', async () => {
    const standIn = { museum: 'The Met', accession: '1', url: 'https://example.org/1', licence: 'CC0' };
    const content = await writeContent('listed', { one: { ...WORK, standIn }, two: WORK }, ['one', 'two']);
    const site = JSON.parse(await readFile(join(content, 'site.json'), 'utf8')) as object;
    await writeFile(join(content, 'site.json'), JSON.stringify({ ...site, listed: true }));
    const { problems, ok } = await run(content, 'listed-out');
    expect(ok).toBe(true);
    expect(problems[0]).toEqual({
      level: 'warning', file: expect.stringContaining('site.json') as string, text: expect.stringContaining('1 of 2 works') as string,
    });
  });
});

describe('photos in other colour modes', () => {
  it.each([
    ['grey', () => sharp(picture).toColourspace('b-w').jpeg().toBuffer()],
    ['CMYK', () => sharp(picture).toColourspace('cmyk').jpeg().toBuffer()],
    ['Display P3', () => sharp(picture).withIccProfile('p3').jpeg({ quality: 95 }).toBuffer()],
  ] as const)('come out in sRGB: %s', async (name, make) => {
    const content = await writeContent('mode', { one: { ...WORK, crop: undefined } }, ['one']);
    await writeFile(join(content, 'works/one/painting.jpg'), await make());
    expect(errorsOf(await run(content, 'mode-out'))).toEqual([]);
    const work = (await manifestOf('mode-out')).works[0];
    if (!work) throw new Error('a work expected');
    const { space, channels, icc } = await sharp(join(root, 'mode-out/public', work.files.full)).metadata();
    expect([space, channels, icc]).toEqual(['srgb', 3, undefined]);
    if (name !== 'Display P3') return;
    // The same blue as in the sRGB photo, not the raw P3 numbers.
    const [red, green, blue] = Buffer.from(work.seed, 'base64');
    expect(Math.abs((red ?? 0) - 70)).toBeLessThan(12);
    expect(Math.abs((green ?? 0) - 130)).toBeLessThan(12);
    expect(Math.abs((blue ?? 0) - 200)).toBeLessThan(12);
  });
});

describe('a photo that a camera stored on its side', () => {
  it('is turned upright before anything is cut out of it', async () => {
    const content = await writeContent('turned', { one: { ...WORK, crop: undefined } }, ['one']);
    // Orientation 6: the stored pixels lie on their left side.
    const stored = await sharp(picture).rotate(-90).withMetadata({ orientation: 6 }).jpeg({ quality: 92 }).toBuffer();
    await writeFile(join(content, 'works/one/painting.jpg'), stored);
    const report = await run(content, 'turned-out');
    expect(errorsOf(report)).toEqual([]);
    const work = (await manifestOf('turned-out')).works[0];
    if (!work) throw new Error('a work expected');
    expect(work.fullPixels).toEqual([1000, 1400]);
    const seed = Buffer.from(work.seed, 'base64');
    const [left, right] = [seed.subarray(0, 3), seed.subarray((SEED_W - 1) * 3, SEED_W * 3)];
    expect(left[2]).toBeGreaterThan(left[0] ?? 255);
    expect(right[0]).toBeGreaterThan(right[2] ?? 255);
  });
});
