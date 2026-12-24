/** Plain words for colours. They say how a colour looks, never which pigment was used. */
import { chroma, hexToRgb, rgbToLab } from './colour.ts';
import type { Lab } from './colour.ts';

const WORDS: Readonly<Record<string, string>> = {
  black: '#151315',
  'dark grey': '#474546',
  grey: '#868585',
  'pale grey': '#c3c2be',
  white: '#f4f2ee',
  cream: '#f1e4c6',
  beige: '#d6c0a0',
  'grey brown': '#74675c',
  'pale brown': '#b39270',
  brown: '#7d5230',
  'red brown': '#87452e',
  'dark brown': '#3e2a1f',
  'bright red': '#d8391f',
  'soft red': '#c65f55',
  'dark red': '#8c211f',
  'wine red': '#64202f',
  'orange red': '#e2582c',
  orange: '#e87d2a',
  'dark orange': '#bd6122',
  'pale orange': '#efb078',
  'golden orange': '#dc9836',
  peach: '#f2c9a6',
  'golden yellow': '#e0b13a',
  'bright yellow': '#f5cb22',
  'pale yellow': '#f2df96',
  'dark yellow': '#a98a2c',
  'dull yellow': '#b5a266',
  'yellow green': '#b7bb38',
  'olive green': '#77792c',
  'dark olive green': '#44461f',
  'moss green': '#8d9446',
  'dull green': '#62694a',
  'leaf green': '#538036',
  'pale green': '#b3d2a3',
  'soft green': '#8db987',
  'dark green': '#1f4029',
  'grey green': '#7f9080',
  'dark grey green': '#47523f',
  'sea green': '#4f9780',
  'blue green': '#2b6b6a',
  turquoise: '#64bdb6',
  'pale turquoise': '#b0d9d3',
  'pale blue': '#bcd2e2',
  'sky blue': '#7aaedb',
  'bright blue': '#2e66c4',
  'deep blue': '#203b86',
  'dark blue': '#263f61',
  'grey blue': '#66809e',
  'pale lilac': '#cdc6de',
  lilac: '#a39bc9',
  violet: '#5c4a9f',
  purple: '#7a3d80',
  'dark purple': '#38243f',
  'grey purple': '#83748c',
  'grey lilac': '#a29daf',
  'purple pink': '#b1487b',
  'rose pink': '#cf6d87',
  pink: '#e69ba6',
  'pale pink': '#f1d2cc',
  'dusty pink': '#c4a297',
};

const KNOWN = Object.entries(WORDS).map(([name, hex]) => ({ name, lab: rgbToLab(hexToRgb(hex)) }));

export const COLOUR_WORDS: readonly string[] = KNOWN.map(({ name }) => name);

/** Weaker than this, a colour has no hue to the eye, and a word such as "brown" would be wrong for it. */
const HUELESS = 0.012;

/** A word names the hue first, so a wrong hue counts most and a wrong lightness least. */
function difference(one: Lab, two: Lab): number {
  const [strengthOne, strengthTwo] = [chroma(one), chroma(two)];
  const apart = Math.hypot(one[1] - two[1], one[2] - two[2]);
  const strength = strengthOne - strengthTwo;
  const hue = Math.sqrt(Math.max(0, apart ** 2 - strength ** 2));
  return Math.hypot(0.7 * (one[0] - two[0]), (strengthOne < HUELESS ? 5 : 1.8) * strength, 2.8 * hue);
}

/** A word for each colour of a painting, and no word twice. Where two colours want the same one, the nearer gets it. */
export function namesFor(colours: readonly Lab[]): readonly string[] {
  if (colours.length > KNOWN.length) throw new Error(`There are only ${KNOWN.length} colour words, not ${colours.length}.`);
  const nearestFirst = colours
    .flatMap((colour, at) => KNOWN.map(({ name, lab }) => ({ at, name, off: difference(colour, lab) })))
    .toSorted((one, two) => one.off - two.off);
  const names = new Map<number, string>();
  const taken = new Set<string>();
  for (const { at, name } of nearestFirst) {
    if (names.has(at) || taken.has(name)) continue;
    names.set(at, name);
    taken.add(name);
  }
  return colours.map((_, at) => names.get(at) ?? '');
}
