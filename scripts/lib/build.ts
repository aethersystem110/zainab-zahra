/** From content/ to the pictures and the manifest, in one go or not at all. */
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Manifest, Work } from '../../src/core/types.ts';
import { keyOf, makerVersion, readCache } from './cache.ts';
import type { Cache, CacheEntry } from './cache.ts';
import { isOpen } from './choose.ts';
import { readContent } from './content.ts';
import type { FoundWork } from './content.ts';
import { leftOut } from './dabs.ts';
import { alikePages } from './neighbours.ts';
import { hasPictures, makeStage, moveIn, placesIn, removeGone, replaceFile } from './output.ts';
import type { Places } from './output.ts';
import { FILES, makeWork } from './pictures.ts';
import { inTurns } from './pool.ts';
import { about, isError, messageOf } from './problems.ts';
import type { Problem } from './problems.ts';
import { readWords } from './words.ts';

const AT_ONCE = 4;

export interface BuildOptions {
  /** Folder with site.json and works/. */
  readonly content: string;
  /** Folder that gets public/art, src/generated/manifest.json and .cache/art.json. */
  readonly out: string;
  /** Folder with words.png and words.json. */
  readonly assets: string;
  /** Make every picture again. */
  readonly force?: boolean;
}

export interface BuildReport {
  readonly ok: boolean;
  readonly problems: readonly Problem[];
  /** Slugs, in deck order. */
  readonly made: readonly string[];
  readonly kept: readonly string[];
  readonly removed: readonly string[];
  /** Those whose colours, letters or pigments were chosen here, because work.json does not name them. */
  readonly chosen: readonly string[];
}

interface Plan {
  readonly source: FoundWork;
  readonly key: string;
  /** The entry from last time, when nothing changed since. */
  readonly known: Work | null;
}

interface Batch {
  readonly made: readonly Work[];
  readonly problems: readonly Problem[];
}

const stopped = (problems: readonly Problem[]): BuildReport =>
  ({ ok: false, problems, made: [], kept: [], removed: [], chosen: [] });

const asJson = (value: unknown): Buffer => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

async function planWork(source: FoundWork, version: string, cache: Cache, art: string): Promise<Plan> {
  const key = keyOf(version, source);
  const entry = cache[source.slug];
  const current = entry?.key === key && (await hasPictures(join(art, source.slug)));
  return { source, key, known: current ? entry.work : null };
}

/** A work that fails becomes a problem, so that the others can still report theirs. */
async function makeAll(sources: readonly FoundWork[], assets: string, stage: string): Promise<Batch> {
  if (sources.length === 0) return { made: [], problems: [] };
  const sheet = await readWords(assets);
  const batches = await inTurns(sources, AT_ONCE, async (source): Promise<Batch> => {
    try {
      return { made: [await makeWork(source, sheet, join(stage, source.slug))], problems: [] };
    } catch (error) {
      const text = `No pictures could be made of this. ${messageOf(error)}`;
      return { made: [], problems: about('error', source.painting, text) };
    }
  });
  return { made: batches.flatMap(({ made }) => made), problems: batches.flatMap(({ problems }) => problems) };
}

/** What is known about every work now, in deck order. */
const entriesFrom = (plans: readonly Plan[], made: readonly Work[]): readonly CacheEntry[] =>
  plans.map(({ source, key, known }): CacheEntry => {
    const work = known ?? made.find(({ slug }) => slug === source.slug);
    if (!work) throw new Error(`There is no manifest entry for "${source.slug}".`);
    return { key, work };
  });

async function publish(entries: readonly CacheEntry[], made: readonly Work[], places: Places, stage: string): Promise<void> {
  for (const { slug } of made) await moveIn(stage, places.art, slug);
  const manifest: Manifest = { works: entries.map(({ work }) => work) };
  const first = manifest.works[0];
  if (first) await replaceFile(stage, join(places.art, FILES.og), await readFile(join(places.art, first.slug, FILES.og)));
  await replaceFile(stage, places.manifest, asJson(manifest));
  // Last, so that a run that is cut short is done again.
  const cache: Cache = Object.fromEntries(entries.map((entry) => [entry.work.slug, entry]));
  await replaceFile(stage, places.cache, asJson(cache));
}

export async function buildArt({ content, out, assets, force = false }: BuildOptions): Promise<BuildReport> {
  const found = await readContent(content);
  if (found.problems.some(isError)) return stopped(found.problems);
  const places = placesIn(out);
  const [version, last] = await Promise.all([makerVersion(assets), readCache(places.cache)]);
  const plans = await Promise.all(
    found.works.map((source) => planWork(source, version, force ? {} : last.cache, places.art)),
  );
  const stage = await makeStage(places.cacheFolder);
  try {
    const { made, problems } = await makeAll(plans.filter(({ known }) => !known).map(({ source }) => source), assets, stage);
    if (problems.length > 0) return stopped([...found.problems, ...problems]);
    const entries = entriesFrom(plans, made);
    await publish(entries, made, places, stage);
    const gone = await removeGone(places.art, plans.map(({ source }) => source.slug));
    const alike = about('warning', join(content, 'site.json'), ...alikePages(entries.map(({ work }) => work)));
    const noDab = entries.flatMap(({ work: { slug, pigments } }, i) =>
      about('warning', join(content, 'works', slug, 'work.json'), ...leftOut(found.works[i]?.work.pigments, pigments)));
    return {
      ok: true,
      problems: [...found.problems, ...alike, ...noDab, ...last.problems, ...gone.problems],
      made: made.map(({ slug }) => slug),
      kept: plans.filter(({ known }) => known).map(({ source }) => source.slug),
      removed: gone.removed,
      chosen: found.works.filter(({ work }) => isOpen(work)).map(({ slug }) => slug),
    };
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
