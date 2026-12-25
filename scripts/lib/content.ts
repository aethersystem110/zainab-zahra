/** Reads the content folder and lists everything wrong with it before any picture is made. */
import { createHash } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import type { Site, WorkFile } from '../../src/core/types.ts';
import type { WorkSource } from './pictures.ts';
import { inTurns } from './pool.ts';
import { about, isMissing, messageOf, whyUnreadable } from './problems.ts';
import type { Problem } from './problems.ts';
import { isSlug, siteErrors, workErrors, workWarnings } from './rules.ts';
import { slipIn } from './slips.ts';
import { shownRect } from './windows.ts';
import type { Size } from './windows.ts';

const LEAST_PIXELS = 1200;
const GOOD_PIXELS = 2400;

export interface FoundWork extends WorkSource {
  /** Changes whenever painting.jpg or work.json does. */
  readonly fingerprint: string;
}

export interface Content {
  /** In deck order; complete only when no problem is an error. */
  readonly works: readonly FoundWork[];
  readonly problems: readonly Problem[];
}

const hash = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

type Reading<Value> = { readonly value: Value; readonly hash: string } | { readonly problem: string };

/** Reads a file and hands its bytes on. A file that cannot be read is a problem to report, like any other. */
async function reading<Value>(file: string, use: (bytes: Buffer) => Promise<Reading<Value>>): Promise<Reading<Value>> {
  let bytes: Buffer;
  try {
    bytes = await readFile(file);
  } catch (error) {
    return { problem: whyUnreadable(error) };
  }
  return use(bytes);
}

/** The parser may quote a piece of the file, line breaks included, and say once more that this is not JSON. */
const inOneLine = (error: unknown): string => messageOf(error).replace(/ is not valid JSON$/, '').replace(/\s+/g, ' ');

async function parse(bytes: Buffer): Promise<Reading<unknown>> {
  // Some Windows editors put an invisible mark at the start, which JSON does not allow.
  const json = bytes.toString('utf8').replace(/^\uFEFF/, '');
  try {
    return { value: JSON.parse(json) as unknown, hash: hash(bytes) };
  } catch (error) {
    return { problem: slipIn(json) ?? `This is not valid JSON. ${inOneLine(error)}.` };
  }
}

/** The usable part of "order", or null when there is none. */
function orderIn(site: unknown): readonly string[] | null {
  if (typeof site !== 'object' || site === null || !('order' in site) || !Array.isArray(site.order)) return null;
  return [...new Set(site.order.filter(isSlug))];
}

interface SiteReading {
  readonly order: readonly string[] | null;
  readonly listed: boolean;
  readonly problems: readonly Problem[];
}

async function readSite(file: string): Promise<SiteReading> {
  const site = await reading(file, parse);
  if ('problem' in site) return { order: null, listed: false, problems: about('error', file, site.problem) };
  const errors = siteErrors(site.value);
  const listed = errors.length === 0 && (site.value as Site).listed;
  return { order: orderIn(site.value), listed, problems: about('error', file, ...errors) };
}

function listedTooEarly(file: string, works: readonly FoundWork[]): readonly Problem[] {
  const standIns = works.filter(({ work }) => work.standIn).length;
  if (standIns === 0) return [];
  const text = `"listed" is true, but ${standIns} of ${works.length} works are museum paintings. Search engines would show them under her name.`;
  return about('warning', file, text);
}

/** What a folder holds, without hidden files, or null when there is no such folder. */
async function entriesIn(folder: string): Promise<readonly Dirent[] | null> {
  try {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries.filter(({ name }) => !name.startsWith('.')).toSorted((one, two) => (one.name < two.name ? -1 : 1));
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function measure(bytes: Buffer): Promise<Reading<Size>> {
  try {
    const { autoOrient, compression } = await sharp(bytes).metadata();
    // The size of such a photo can be read, but sharp comes without the decoder for its pixels.
    if (compression === 'hevc')
      return { problem: 'This is a photo in the HEIC format of an iPhone with the name of a JPEG. Open it and export it as JPEG.' };
    return { value: { width: autoOrient.width, height: autoOrient.height }, hash: hash(bytes) };
  } catch (error) {
    return { problem: `This cannot be read as a picture. ${messageOf(error)}` };
  }
}

/** When a file is missing, what is there instead may show why: Windows hides the end of work.json.txt. */
async function readOneOf<Value>(files: readonly string[], file: string, use: (bytes: Buffer) => Promise<Reading<Value>>): Promise<Reading<Value>> {
  if (files.includes(basename(file))) return reading(file, use);
  return { problem: `The file is missing. The folder holds ${files.length > 0 ? files.join(', ') : 'nothing'}.` };
}

const longest = ({ width, height }: Size): number => Math.max(width, height);
const inPixels = ({ width, height }: Size): string => `${width} x ${height} pixels`;

function paintingErrors(size: Size): readonly string[] {
  if (longest(size) >= LEAST_PIXELS) return [];
  return [`The painting has ${inPixels(size)}. The longest side needs at least ${LEAST_PIXELS}.`];
}

function paintingWarnings(size: Size, shown: Size): readonly string[] {
  if (longest(size) < GOOD_PIXELS)
    return [`The painting has ${inPixels(size)}. Under ${GOOD_PIXELS} on the longest side it looks soft when opened.`];
  if (longest(shown) < LEAST_PIXELS) return [`"crop" leaves only ${inPixels(shown)} to show, which looks soft.`];
  return [];
}

interface FolderReading {
  readonly works: readonly FoundWork[];
  readonly problems: readonly Problem[];
}

async function readWork(folder: string, slug: string, position: number): Promise<FolderReading> {
  const files = (await entriesIn(folder))?.map(({ name }) => name);
  if (!files) return { works: [], problems: about('error', folder, 'There is no such folder, but "order" in site.json names it.') };
  const [json, painting] = [join(folder, 'work.json'), join(folder, 'painting.jpg')];
  const [facts, size] = await Promise.all([readOneOf(files, json, parse), readOneOf(files, painting, measure)]);
  const errors = [
    ...about('error', json, ...('problem' in facts ? [facts.problem] : workErrors(facts.value))),
    ...about('error', painting, ...('problem' in size ? [size.problem] : paintingErrors(size.value))),
  ];
  if (errors.length > 0 || 'problem' in facts || 'problem' in size) return { works: [], problems: errors };
  const work = facts.value as WorkFile;
  const shown = shownRect(size.value, work.crop);
  return {
    works: [{ slug, position, work, painting, fingerprint: `${size.hash} ${facts.hash}` }],
    problems: [
      ...about('warning', json, ...workWarnings(work, shown)),
      ...about('warning', painting, ...paintingWarnings(size.value, shown)),
    ],
  };
}

export async function readContent(content: string): Promise<Content> {
  const [siteFile, folder] = [join(content, 'site.json'), join(content, 'works')];
  const [site, entries] = await Promise.all([readSite(siteFile), entriesIn(folder)]);
  const folders = (entries ?? []).filter((entry) => entry.isDirectory()).map(({ name }) => name);
  // Without a usable order every folder is checked, so that all problems show up in one go.
  const order = site.order ?? folders;
  const readings = await inTurns(order, 4, (slug, position) => readWork(join(folder, slug), slug, position));
  const unused = folders.filter((slug) => !order.includes(slug)).flatMap((slug) =>
    about('warning', join(folder, slug), '"order" in site.json does not name this folder, so the work is not shown.'));
  const works = readings.flatMap((reading) => reading.works);
  const early = site.listed ? listedTooEarly(siteFile, works) : [];
  return { works, problems: [...site.problems, ...early, ...readings.flatMap(({ problems }) => problems), ...unused] };
}
