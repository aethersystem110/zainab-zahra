/** Reads the two files the pages are made from, and says in plain words what is wrong with them. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteErrors } from '../scripts/lib/rules.ts';
import type { Site, Work } from '../src/core/types.ts';
import type { PageData } from './page-list.ts';

const SITE = 'content/site.json';
const MANIFEST = 'src/generated/manifest.json';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

const readText = (root: string, file: string, advice: string): string => {
  try {
    return readFileSync(join(root, file), 'utf8');
  } catch (error) {
    if (isMissing(error)) throw new Error(`${file} is missing. ${advice}`, { cause: error });
    throw error;
  }
};

const readJson = (root: string, file: string, advice: string): unknown => {
  // Some Windows editors put an invisible mark at the start, which JSON does not allow.
  const text = readText(root, file, advice).replace(/^\uFEFF/, '');
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`${file} is not valid JSON. ${messageOf(error)}`, { cause: error });
  }
};

export const readSite = (root: string): Site => {
  const value = readJson(root, SITE, 'It holds the address of the site, the text about the artist and the order of the works.');
  const problems = siteErrors(value);
  if (problems.length > 0) throw new Error(`${SITE} has to be corrected:\n  ${problems.join('\n  ')}`);
  return value as Site;
};

/** "https://name.github.io/zainab-zahra/" lies at "/zainab-zahra/", a domain of its own at "/". */
export const basePath = (site: Site): string => new URL(site.url).pathname;

const isManifest = (value: unknown): value is { readonly works: readonly Work[] } =>
  typeof value === 'object' && value !== null && 'works' in value && Array.isArray(value.works);

const readWorks = (root: string): readonly Work[] => {
  const advice = 'Run "npm run art" first: it makes the pictures and writes this file.';
  const value = readJson(root, MANIFEST, advice);
  if (!isManifest(value)) throw new Error(`${MANIFEST} does not list any works. ${advice}`);
  return value.works;
};

export const readPageData = (root: string): PageData => {
  const site = readSite(root);
  const made = readWorks(root);
  const works = site.order.map((slug) => {
    const work = made.find((candidate) => candidate.slug === slug);
    if (!work) throw new Error(`${SITE} names "${slug}", which has no pictures yet. Run "npm run art".`);
    return work;
  });
  const [first, ...others] = works;
  if (!first) throw new Error(`"order" in ${SITE} is empty. It needs at least one work.`);
  return { site, base: basePath(site), works: [first, ...others] };
};
