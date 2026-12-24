/** Suggests which spots of a painting fill her name, and colours for its page. Changes nothing in content/. */
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { frameOf, pictureOn } from '../src/core/layout.ts';
import type { Colours, Point } from '../src/core/types.ts';
import { cutPixels, decode } from './lib/pixels.ts';
import type { Pixels } from './lib/pixels.ts';
import { isMissing, messageOf } from './lib/problems.ts';
import { isSlug } from './lib/rules.ts';
import { asLines, draftIn, tidyPoint, toAddByHand } from './lib/suggest-draft.ts';
import type { Draft } from './lib/suggest-draft.ts';
import { bestLetters, dotsIn, fieldOf, SCREEN, ZOOMS } from './lib/suggest-letters.ts';
import type { Dots, Letters, Side } from './lib/suggest-letters.ts';
import { coloursFrom, edgePixels, pigmentsFrom, samplePixels, swatchesOf } from './lib/suggest-palette.ts';
import { drawSheet } from './lib/suggest-sheet.ts';
import type { Cell } from './lib/suggest-sheet.ts';
import { shownRect } from './lib/windows.ts';
import type { Rect } from './lib/windows.ts';
import { readWords } from './lib/words.ts';
import type { WordSheet } from './lib/words.ts';

const PROJECT = join(import.meta.dirname, '..');
const HELP = `node scripts/suggest.ts <slug> [--zoom number]

  Looks at content/works/<slug>/painting.jpg, prints lines for its work.json, and writes
  .cache/suggest/<slug>.jpg: her name filled with the best three spots for each side.
  Colours that work.json already has are used, missing ones are suggested.

  --zoom  tries only this enlargement, from 2 to 14. Default: the best of ${ZOOMS.join(', ')}`;

const shortPath = (file: string): string => relative(PROJECT, file);

/** Enough to see stripes and folds, small enough to try thousands of spots in a second. */
const FIELD_WIDTH = 640;

async function readDraft(file: string): Promise<Draft> {
  try {
    return draftIn(await readFile(file, 'utf8'));
  } catch (error) {
    if (isMissing(error)) return {};
    throw new Error(`${shortPath(file)} cannot be used yet. ${messageOf(error)}`);
  }
}

async function readPainting(file: string): Promise<Pixels> {
  try {
    await access(file);
    return await decode(file);
  } catch (error) {
    if (isMissing(error)) throw new Error(`There is no ${shortPath(file)}.`);
    throw new Error(`${shortPath(file)} cannot be read as a picture. Open it and export it as JPEG. ${messageOf(error)}`);
  }
}

async function searchLetters(
  picture: Pixels, shown: Rect, colours: Colours, sheet: WordSheet, zooms: readonly number[],
): Promise<{ readonly letters: Letters; readonly card: number }> {
  const aspect = shown.height / shown.width;
  const card = pictureOn(frameOf(SCREEN.width, SCREEN.height).folio, aspect).w;
  const width = Math.min(FIELD_WIDTH, shown.width);
  const reduced = await cutPixels(picture, shown, { width, height: Math.round(width * aspect) });
  const words = (side: Side): readonly Dots[] => [dotsIn(sheet, side, 'latin', aspect), dotsIn(sheet, side, 'urdu', aspect)];
  const search = { field: fieldOf(reduced, colours), words: { left: words('left'), right: words('right') }, source: shown.width, card };
  return { letters: bestLetters(search, zooms), card };
}

/** The search counts in shares of the shown part, work.json in shares of the whole painting. */
const inPainting = (picture: Pixels, shown: Rect) => ([x, y]: Point): Point =>
  tidyPoint([(shown.left + x * shown.width) / picture.width, (shown.top + y * shown.height) / picture.height]);

/** Three spots for each side, and what work.json has now. */
function cellsFrom({ zoom, left, right }: Letters, place: (at: Point) => Point, now: Draft['letters']): readonly Cell[] {
  const found = ([['left', left], ['right', right]] as const).flatMap(([side, spots]) =>
    spots.map(({ at, score }, i): Cell => ({
      side, zoom,
      at: place(at),
      mark: `${side === 'left' ? 'L' : 'R'}${i + 1}`,
      caption: `${side} ${i + 1}: ${place(at).join(', ')}, zoom ${zoom}, ${Math.round(score.clear * 100)} % clear of the page`,
    })));
  if (!now) return found;
  const present = (side: Side): Cell =>
    ({ side, at: now[side], zoom: now.zoom, mark: side === 'left' ? 'L' : 'R', caption: `${side} in work.json: ${now[side].join(', ')}, zoom ${now.zoom}` });
  return [...found, present('left'), present('right')];
}

async function suggest(slug: string, zooms: readonly number[]): Promise<void> {
  const folder = join(PROJECT, 'content', 'works', slug);
  const [draft, picture, sheet] = await Promise.all([
    readDraft(join(folder, 'work.json')), readPainting(join(folder, 'painting.jpg')), readWords(join(PROJECT, 'assets')),
  ]);
  const shown = shownRect(picture, draft.crop);
  const swatches = swatchesOf(samplePixels(picture, shown));
  const colours = draft.colours ?? coloursFrom(swatches, swatchesOf(edgePixels(picture, shown)));
  const pigments = draft.pigments ?? pigmentsFrom(swatches);
  const { letters, card } = await searchLetters(picture, shown, colours, sheet, zooms);
  const [left, right] = [letters.left[0], letters.right[0]];
  if (!left || !right) throw new Error('No spot of this painting could be judged. Is the shown part very small?');
  const place = inPainting(picture, shown);
  const target = join(PROJECT, '.cache', 'suggest', `${slug}.jpg`);
  await mkdir(join(PROJECT, '.cache', 'suggest'), { recursive: true });
  await writeFile(target, await drawSheet({ picture, shown, card, colours, pigments, cells: cellsFrom(letters, place, draft.letters) }, sheet));
  const lines: Draft = {
    ...(draft.colours ? {} : { colours }),
    letters: { zoom: letters.zoom, left: place(left.at), right: place(right.at) },
    ...(draft.pigments ? {} : { pigments }),
  };
  const seen = `${slug}: ${shown.width} x ${shown.height} pixels shown. Have a look at ${shortPath(target)}.`;
  console.log([seen, asLines(lines), toAddByHand(pigments)].filter(Boolean).join('\n\n') + '\n');
}

function readOptions() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { zoom: { type: 'string' }, help: { type: 'boolean', default: false } },
    });
    if (values.help) return { help: true, slug: '', zooms: ZOOMS };
    const [slug] = positionals;
    if (positionals.length !== 1 || !isSlug(slug)) throw new Error('Name one folder of content/works, for example tiger-hunt.');
    const zoom = Number(values.zoom);
    if (values.zoom !== undefined && !(zoom >= 2 && zoom <= 14)) throw new Error(`--zoom must be a number from 2 to 14, not "${values.zoom}".`);
    return { help: false, slug, zooms: values.zoom === undefined ? ZOOMS : [zoom] };
  } catch (error) {
    console.error(`${messageOf(error)}\n\n${HELP}`);
    process.exitCode = 1;
    return null;
  }
}

const options = readOptions();
if (options?.help) console.log(HELP);
else if (options) {
  try {
    await suggest(options.slug, options.zooms);
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}
