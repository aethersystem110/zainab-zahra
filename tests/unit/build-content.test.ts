import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readContent } from '../../scripts/lib/content.ts';
import { whyUnreadable } from '../../scripts/lib/problems.ts';

/** A photo as an iPhone stores it, 64 x 64 grey pixels: every other program opens it, sharp may not. */
const HEIC = Buffer.from(
  'AAAAGGZ0eXBoZWljAAAAAG1pZjFoZWljAAABKm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAADnBpdG0AAAAAAAEAAAAe'
  + 'aWxvYwAAAABEAAABAAEAAAABAAABSgAAABAAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAK5pcHJwAAAAkWlwY28AAAB1aHZjQwEB'
  + 'YAAAAJAAAAAAAB7wAPz9+PgAAA8DoAABABhAAQwB//8BYAAAAwCQAAADAAADAB6VmAmhAAEAKEIBAQFgAAADAJAAAAMAAAMAHqAggQWWVmkkyvAWgIAA'
  + 'AAMAgAAADISiAAEAB0QBwXK0IkAAAAAUaXNwZQAAAAAAAABAAAAAQAAAABVpcG1hAAAAAAAAAAEAAQKBAgAAABhtZGF0AAAADCgBrx2A9wFb1r7M8A==',
  'base64',
);

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'zz-content-'));
});
afterAll(() => rm(root, { recursive: true, force: true }));

/** What is said about the files that `fill` puts into the folder of the only work. */
async function said(name: string, fill: (folder: string) => Promise<unknown>): Promise<Readonly<Record<string, string>>> {
  const folder = join(root, name, 'works', 'one');
  await mkdir(folder, { recursive: true });
  await fill(folder);
  const { problems } = await readContent(join(root, name));
  return Object.fromEntries(problems.map(({ file, text }) => [file.split(/[\\/]/).at(-1), text]));
}

describe('files that cannot be used', () => {
  it('are told apart from missing ones, both in one go', async () => {
    const problems = await said('folders', (folder) =>
      Promise.all(['work.json', 'painting.jpg'].map((name) => mkdir(join(folder, name)))));
    expect(problems).toEqual({
      'site.json': 'The file is missing.',
      'work.json': 'This is a folder, but a file is needed here.',
      'painting.jpg': 'This is a folder, but a file is needed here.',
    });
  });

  it('may only have another name', async () => {
    const problems = await said('names', (folder) =>
      Promise.all(['work.json.txt', 'Painting.jpeg'].map((name) => writeFile(join(folder, name), 'x'))));
    const missing = 'The file is missing. The folder holds Painting.jpeg, work.json.txt.';
    expect(problems).toMatchObject({ 'work.json': missing, 'painting.jpg': missing });
  });

  it('may be a link that leads nowhere', async () => {
    const problems = await said('link', (folder) => symlink('nowhere.jpg', join(folder, 'painting.jpg')));
    expect(problems['painting.jpg']).toBe('The file is missing.');
  });

  it('may be closed to this user', () => {
    const refusal = Object.assign(new Error("EACCES: permission denied, open 'x'"), { code: 'EACCES' });
    expect(whyUnreadable(refusal)).toBe('There is no permission to read this file.');
    expect(whyUnreadable(new Error('EIO: i/o error, read'))).toBe('This file cannot be read. EIO: i/o error, read.');
  });
});

describe('a painting.jpg that is no JPEG', () => {
  it('may be a photo straight from an iPhone, and the way out is named', async () => {
    const problems = await said('iphone', (folder) => writeFile(join(folder, 'painting.jpg'), HEIC));
    expect(problems['painting.jpg']).toMatch(/HEIC.*export it as JPEG/);
  });

  it('may be no picture at all', async () => {
    const problems = await said('words', (folder) => writeFile(join(folder, 'painting.jpg'), 'hello'));
    expect(problems['painting.jpg']).toMatch(/^This cannot be read as a picture\. /);
  });
});

describe('a slip in the JSON', () => {
  const saidOf = async (json: string): Promise<string | undefined> =>
    (await said('json', (folder) => writeFile(join(folder, 'work.json'), json)))['work.json'];

  it('is told in plain words when it is a usual one', async () => {
    expect(await saidOf('{\n  "title": "x",\n  "date": "2026",\n}')).toBe('Take away the comma in line 3, because only } follows.');
    expect(await saidOf('\uFEFF{ “title”: “x” }')).toBe('Line 1 has the quote “ where only " works.');
  });

  it.each(['{\n  "a": 1,,\n  "b": 2\n}', '{ "zoom": [.5, 2] }', '{}{}'])('is told once and in one line when it is not: %j', async (json) => {
    const problem = await saidOf(json);
    expect(problem).toMatch(/^This is not valid JSON\. .+[^.]\.$/);
    expect(problem?.match(/not valid JSON/g)).toHaveLength(1);
  });
});

describe('a painting of 2400 pixels', () => {
  const work = {
    title: 'Test sheet',
    kind: 'abstract',
    date: '2026',
    colours: { page: '#c96a33', name: '#4f8cc4', ink: '#24120a' },
    letters: { zoom: 5, left: [0.1, 0.5], right: [0.2, 0.5] },
    pigments: [{ name: 'orange', hex: '#c96a33' }, { name: 'blue', hex: '#4f8cc4' }, { name: 'white', hex: '#efe9dc' }],
  };
  const flat = sharp({ create: { width: 2400, height: 300, channels: 3, background: '#c96a33' } });

  it.each([
    ['whole', 1, {}],
    ['half', 0.5, {}],
    ['two fifths', 0.4, { 'painting.jpg': '"crop" leaves only 960 x 300 pixels to show, which looks soft.' }],
  ])('is worth a word when the crop leaves too little of it: %s', async (name, right, expected) => {
    const problems = await said(name, async (folder) => {
      await writeFile(join(folder, 'work.json'), JSON.stringify({ ...work, crop: [0, 0, right, 1] }));
      await flat.clone().jpeg().toFile(join(folder, 'painting.jpg'));
    });
    expect(problems).toEqual({ 'site.json': 'The file is missing.', ...expected });
  });
});
