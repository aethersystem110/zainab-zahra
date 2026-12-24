import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasPictures, makeStage, removeGone } from '../../scripts/lib/output.ts';
import { FILES } from '../../scripts/lib/pictures.ts';

const PICTURES = Object.values(FILES);

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'zz-output-'));
});
afterAll(() => rm(root, { recursive: true, force: true }));

async function fill(folder: string, names: readonly string[]): Promise<string> {
  await mkdir(folder, { recursive: true });
  await Promise.all(names.map((name) => writeFile(join(folder, name), 'x')));
  return folder;
}

describe('the pictures of the last run', () => {
  it('count only when all are there and none is empty, as after a loss of power', async () => {
    const folder = await fill(join(root, 'kept'), PICTURES);
    expect(await hasPictures(folder)).toBe(true);
    await writeFile(join(folder, FILES.card), '');
    expect(await hasPictures(folder)).toBe(false);
    await rm(join(folder, FILES.card));
    expect(await hasPictures(folder)).toBe(false);
  });
});

describe('the pictures of works that are gone', () => {
  it('go, also when a Mac has put a hidden file beside them', async () => {
    const art = join(root, 'art');
    await fill(join(art, 'stays'), PICTURES);
    await fill(join(art, 'gone'), [...PICTURES, '.DS_Store']);
    await fill(join(art, 'no-pictures'), ['.DS_Store']);
    expect(await removeGone(art, ['stays'])).toEqual({ removed: ['gone'], problems: [] });
    expect((await readdir(art)).toSorted()).toEqual(['no-pictures', 'stays']);
  });
});

describe('the side folder of a run', () => {
  it('clears away what a stopped run left behind, but not what another run may be using', async () => {
    const cache = join(root, 'cache');
    const [stopped, running, notOurs] = await Promise.all(
      ['making-stopped', 'making-running', 'other'].map((name) => fill(join(cache, name), ['x'])),
    );
    const longAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await Promise.all([stopped, notOurs].map((folder) => utimes(folder ?? '', longAgo, longAgo)));
    const stage = await makeStage(cache);
    expect(await readdir(stage)).toEqual([]);
    expect((await readdir(cache)).toSorted()).toEqual([stage, running ?? '', notOurs ?? ''].map((path) => basename(path)).toSorted());
  });
});
