/** Puts finished files in place. Everything is made in a side folder first, so nothing half-written is ever seen. */
import { statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { FILES } from './pictures.ts';
import { about, isMissing } from './problems.ts';
import type { Problem } from './problems.ts';

export interface Places {
  readonly art: string;
  readonly manifest: string;
  readonly cacheFolder: string;
  readonly cache: string;
}

export const placesIn = (root: string): Places => ({
  art: join(root, 'public', 'art'),
  manifest: join(root, 'src', 'generated', 'manifest.json'),
  cacheFolder: join(root, '.cache'),
  cache: join(root, '.cache', 'art.json'),
});

const NAMES: readonly string[] = Object.values(FILES);
const STAGE = 'making-';
const HOUR = 60 * 60 * 1000;

/** A side folder for this run. What stopped runs left behind goes, but a young folder may belong to a run that goes on. */
export async function makeStage(cacheFolder: string): Promise<string> {
  await mkdir(cacheFolder, { recursive: true });
  const stages = (await readdir(cacheFolder)).filter((name) => name.startsWith(STAGE)).map((name) => join(cacheFolder, name));
  const changed = (folder: string): number => statSync(folder, { throwIfNoEntry: false })?.mtimeMs ?? Infinity;
  const left = stages.filter((folder) => Date.now() - changed(folder) > HOUR);
  await Promise.all(left.map((folder) => rm(folder, { recursive: true, force: true })));
  return mkdtemp(join(cacheFolder, STAGE));
}

/** An empty picture is what a computer leaves that lost its power while writing. */
export async function hasPictures(folder: string): Promise<boolean> {
  const found = await Promise.allSettled(NAMES.map((name) => stat(join(folder, name))));
  return found.every((picture) => picture.status === 'fulfilled' && picture.value.size > 0);
}

export async function moveIn(stage: string, art: string, slug: string): Promise<void> {
  await mkdir(join(art, slug), { recursive: true });
  await Promise.all(NAMES.map((name) => rename(join(stage, slug, name), join(art, slug, name))));
}

async function sameAlready(file: string, content: Buffer): Promise<boolean> {
  try {
    return content.equals(await readFile(file));
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

/** Leaves an equal file alone, so that a running dev server does not reload for nothing. */
export async function replaceFile(stage: string, file: string, content: Buffer): Promise<void> {
  if (await sameAlready(file, content)) return;
  const draft = join(stage, basename(file));
  await writeFile(draft, content);
  await mkdir(dirname(file), { recursive: true });
  await rename(draft, file);
}

/** Removes the folders of works that are no longer in the deck: those that hold our pictures and nothing else in sight. */
export async function removeGone(
  art: string,
  slugs: readonly string[],
): Promise<{ removed: readonly string[]; problems: readonly Problem[] }> {
  const entries = await readdir(art, { withFileTypes: true });
  const others = entries.filter((entry) => entry.isDirectory() && !slugs.includes(entry.name)).map(({ name }) => name);
  const extra = await Promise.all(others.map(async (slug) => ({ slug, files: await readdir(join(art, slug)) })));
  const isOurs = (file: string): boolean => NAMES.includes(file);
  const isForeign = (file: string): boolean => !isOurs(file) && !file.startsWith('.');
  const gone = extra.filter(({ files }) => files.some(isOurs) && !files.some(isForeign)).map(({ slug }) => slug);
  await Promise.all(gone.map((slug) => rm(join(art, slug), { recursive: true })));
  const strange = extra.filter(({ files }) => files.some(isForeign)).flatMap(({ slug }) =>
    about('warning', join(art, slug), 'This is not a work in the deck and holds files this script did not make. It was left alone.'));
  return { removed: gone, problems: strange };
}
