/** Reads what is already decided in a work.json that may be unfinished, and prints what is suggested for it. */
import type { Box, Colours, Pigment, Point, WorkFile } from '../../src/core/types.ts';
import { colour, listOf, numberFrom, record, text } from './checks.ts';

/** The parts of a work.json that have to do with colours and letters. Each may still be missing. */
export type Draft = Partial<Pick<WorkFile, 'crop' | 'colours' | 'letters' | 'pigments'>>;

const FIELDS = ['crop', 'colours', 'letters', 'pigments'] as const;
const SHARE = numberFrom(0, 1);
const spot = listOf(SHARE, 2, 2);

const draftShape = record<Required<Draft>>({
  crop: listOf(SHARE, 4, 4),
  colours: record<Colours>({ page: colour, name: colour, ink: colour }),
  letters: record<WorkFile['letters']>({ zoom: numberFrom(2, 14), left: spot, right: spot }),
  pigments: listOf(record<Pigment>({ name: text, hex: colour }), 1, 6),
});

/** Everything else in the file is left to the checks of the build. */
export function draftFrom(value: unknown): Draft {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('It must hold a group of fields in curly brackets.');
  const given = Object.fromEntries(Object.entries(value).filter(([field]) => FIELDS.some((known) => known === field)));
  const missing = FIELDS.filter((field) => !(field in given)).map((field) => `"${field}" is missing.`);
  const problems = draftShape(given, '').filter((problem) => !missing.includes(problem));
  if (problems.length > 0) throw new Error(problems.join(' '));
  const draft = given as Draft;
  const [left, top, right, bottom]: Box = draft.crop ?? [0, 0, 1, 1];
  if (left >= right || top >= bottom) throw new Error('"crop" must go from left to right and from top to bottom.');
  return draft;
}

/** Some Windows editors put an invisible mark at the start of a file, which JSON does not allow. */
export const draftIn = (json: string): Draft => draftFrom(JSON.parse(json.replace(/^\uFEFF/, '')) as unknown);

/** The build refuses a work.json with fewer. */
const LEAST_PIGMENTS = 3;

/** What is left to do when a painting has only one or two clear colours, or nothing. */
export function toAddByHand(pigments: readonly Pigment[]): string {
  const missing = LEAST_PIGMENTS - pigments.length;
  if (missing <= 0) return '';
  return `"pigments" needs at least ${LEAST_PIGMENTS} colours and has only ${pigments.length}. Add ${missing} by hand.`;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

export const tidyPoint = ([x, y]: Point): Point => [round(x), round(y)];

/** Lines to paste into work.json, one field a line. */
export function asLines(fields: Draft): string {
  const list = (pigments: readonly Pigment[]): string =>
    `[\n${pigments.map((pigment) => `    ${inOneLine(pigment)}`).join(',\n')}\n  ]`;
  return Object.entries(fields)
    .map(([name, value]) => `  "${name}": ${name === 'pigments' ? list(value as readonly Pigment[]) : inOneLine(value)}`)
    .join(',\n');
}

const inOneLine = (value: unknown): string =>
  JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ').replace(/\[ /g, '[').replace(/ \]/g, ']');
