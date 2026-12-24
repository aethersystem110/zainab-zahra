import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';

interface Ended {
  readonly code: number;
  readonly out: string;
  readonly errors: string;
}

const COMMAND = join(import.meta.dirname, '../../scripts/build-art.ts');
const run = (...options: readonly string[]): Promise<Ended> =>
  new Promise((done, fail) => {
    execFile(process.execPath, [COMMAND, ...options], (error, out, errors) => {
      if (error && typeof error.code !== 'number') fail(error);
      else done({ code: typeof error?.code === 'number' ? error.code : 0, out, errors });
    });
  });

const WORK = {
  title: 'Test sheet', kind: 'abstract', date: '2026',
  colours: { page: '#c96a33', name: '#4f8cc4', ink: '#24120a' },
  letters: { zoom: 5, left: [0.3, 0.5], right: [0.7, 0.5] },
  pigments: ['#4f8cc4', '#24120a', '#efe9dc'].map((hex) => ({ name: hex, hex })),
};
const SITE = {
  url: 'https://example.org/', name: 'Z', nameUrdu: 'ز', description: 'Paintings.', listed: false,
  contact: { email: null, instagram: null }, about: ['Text.'], order: ['one'],
};

/** A deck of one flat painting that has nothing wrong with it. */
async function writeSound(content: string): Promise<void> {
  const work = join(content, 'works/one');
  await mkdir(work, { recursive: true });
  await sharp({ create: { width: 1300, height: 900, channels: 3, background: '#4f8cc4' } }).jpeg().toFile(join(work, 'painting.jpg'));
  await writeFile(join(work, 'work.json'), JSON.stringify(WORK));
  await writeFile(join(content, 'site.json'), JSON.stringify(SITE));
}

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'zz-command-'));
  await writeSound(join(folder, 'sound'));
  await mkdir(join(folder, 'content/works/one'), { recursive: true });
  await writeFile(join(folder, 'content/site.json'), JSON.stringify({ url: 'http://example.org', order: ['one'] }));
  await writeFile(join(folder, 'content/works/one/work.json'), '{}');
});
afterAll(() => rm(folder, { recursive: true, force: true }));

it('ends with 1, says what to fix in which file and writes nothing', async () => {
  const out = join(folder, 'out');
  const { code, errors } = await run('--content', join(folder, 'content'), '--out', out);
  expect(code).toBe(1);
  expect(errors).toContain('No pictures were written. Please fix:');
  expect(errors).toMatch(/site\.json\n {4}"url" must be a web address that starts with https/);
  expect(errors).toMatch(/one\/work\.json\n {4}"title" is missing/);
  expect(errors.match(/one\/work\.json/g), 'every file is named once').toHaveLength(1);
  expect(errors).toMatch(/one\/painting\.jpg\n {4}The painting is missing\. The folder holds work\.json/);
  await expect(stat(out)).rejects.toThrow('ENOENT');
});

it('explains itself, also after a slip in the options', async () => {
  const [help, slip] = await Promise.all([run('--help'), run('--contents', 'x')]);
  expect(help.code).toBe(0);
  expect(help.out).toContain('--content');
  expect(slip.code).toBe(1);
  expect(slip.errors).toMatch(/--contents[\s\S]*--content /);
});

it('says in one line what it did', async () => {
  const { code, out } = await run('--content', join(folder, 'sound'), '--out', join(folder, 'sound-out'));
  expect(code).toBe(0);
  expect(out).toMatch(/^1 work: 1 made, 0 unchanged, \d+\.\d s\.\n$/);
});

it('tells without a trace of the code when the system stands in the way', async () => {
  const out = join(folder, 'blocked');
  await mkdir(out);
  await writeFile(join(out, '.cache'), 'a file where a folder has to be');
  const { code, errors } = await run('--content', join(folder, 'sound'), '--out', out);
  expect(code).toBe(1);
  expect(errors).toMatch(/The build stopped[^\n]*\n {2}[^\n]*\.cache/);
  expect(errors).not.toMatch(/\n\s+at /);
});
