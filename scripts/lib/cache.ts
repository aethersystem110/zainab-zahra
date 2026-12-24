/** Remembers what every work was made from, so that a run only makes what changed. */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { SEED_H, SEED_W } from '../../src/core/types.ts';
import type { Work } from '../../src/core/types.ts';
import type { FoundWork } from './content.ts';
import { about, isMissing } from './problems.ts';
import type { Problem } from './problems.ts';
import { WORD_FILES } from './words.ts';

export interface CacheEntry {
  readonly key: string;
  readonly work: Work;
}

export type Cache = Readonly<Record<string, CacheEntry>>;

/**
 * Stands for everything besides the content that shapes the pictures: this script, the word sheet, sharp and the
 * size of the seed.
 * Taken from the files themselves, because a number to raise by hand is forgotten sooner or later.
 */
export async function makerVersion(assets: string): Promise<string> {
  const scripts = (await readdir(import.meta.dirname)).filter((name) => name.endsWith('.ts') && !name.startsWith('suggest-'));
  const files = [
    ...scripts.toSorted().map((name) => join(import.meta.dirname, name)),
    ...WORD_FILES.map((name) => join(assets, name)),
  ];
  const parts = await Promise.all(files.map((file) => readFile(file)));
  const sum = createHash('sha256').update(JSON.stringify([sharp.versions, SEED_W, SEED_H]));
  for (const part of parts) sum.update(part);
  return sum.digest('hex');
}

export const keyOf = (version: string, { fingerprint, position }: FoundWork): string =>
  createHash('sha256').update(`${version} ${fingerprint} ${position}`).digest('hex');

export async function readCache(file: string): Promise<{ cache: Cache; problems: readonly Problem[] }> {
  try {
    const cache = JSON.parse(await readFile(file, 'utf8')) as unknown;
    if (typeof cache === 'object' && cache !== null) return { cache: cache as Cache, problems: [] };
  } catch (error) {
    if (isMissing(error)) return { cache: {}, problems: [] };
    if (!(error instanceof SyntaxError)) throw error;
  }
  return { cache: {}, problems: about('warning', file, 'This file is damaged, so every picture is made again.') };
}
