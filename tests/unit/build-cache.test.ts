import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { makerVersion, readCache } from '../../scripts/lib/cache.ts';
import { WORD_FILES } from '../../scripts/lib/words.ts';

const assets = join(import.meta.dirname, '../../assets');

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'zz-cache-'));
});
afterAll(() => rm(root, { recursive: true, force: true }));

describe('the memory of the last run', () => {
  it.each(['null', '5', '"text"', '{ "one": ', ''])('starts afresh and says so when its file holds %j', async (content) => {
    const file = join(root, 'art.json');
    await writeFile(file, content);
    expect(await readCache(file)).toEqual({
      cache: {}, problems: [expect.objectContaining({ level: 'warning', text: expect.stringContaining('damaged') as string })],
    });
  });

  it('is empty before the first run, which is no problem', async () => {
    expect(await readCache(join(root, 'none.json'))).toEqual({ cache: {}, problems: [] });
  });
});

describe('the version of the script', () => {
  it('stays the same with the same files and changes with the shapes of her name', async () => {
    const copy = join(root, 'assets');
    await Promise.all(WORD_FILES.map((name) => cp(join(assets, name), join(copy, name))));
    const version = await makerVersion(assets);
    expect(await makerVersion(copy)).toBe(version);
    await writeFile(join(copy, 'words.json'), '{}');
    expect(await makerVersion(copy)).not.toBe(version);
  });

  it('changes with the size of the seed, because seeds are remembered too', async () => {
    const readAgain = async (): Promise<string> => {
      vi.resetModules();
      return (await import('../../scripts/lib/cache.ts')).makerVersion(assets);
    };
    const version = await makerVersion(assets);
    expect(await readAgain()).toBe(version);
    vi.doMock('../../src/core/types.ts', async (original) => ({ ...(await original<object>()), SEED_W: 24 }));
    expect(await readAgain()).not.toBe(version);
    vi.doUnmock('../../src/core/types.ts');
  });
});
