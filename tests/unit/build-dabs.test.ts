/** Pointing at a dab keeps its colour and lets the rest of the painting step back into the page. */
import { describe, expect, it } from 'vitest';
import { chooseColours } from '../../scripts/lib/choose.ts';
import { hexToRgb, rgbToLab } from '../../scripts/lib/colour.ts';
import { leftOf, leftOut, showsSomething } from '../../scripts/lib/dabs.ts';
import type { Pixels } from '../../scripts/lib/pixels.ts';

const PAGE = '#cf3f1f';
const GOLD = '#ffe06a';
const COLOURS = { page: PAGE, name: GOLD, ink: '#1c0a05' };
const lab = (hex: string) => rgbToLab(hexToRgb(hex));

/** 100 x 100 pixels; `at` tells the colour of every one. */
function paint(at: (x: number, y: number) => string): Pixels {
  const data = new Uint8Array(30_000);
  for (let i = 0; i < 10_000; i++) data.set(hexToRgb(at(i % 100, Math.floor(i / 100))), i * 3);
  return { data, width: 100, height: 100 };
}
const ALL = { left: 0, top: 0, width: 100, height: 100 };
const pixelsOf = ({ data }: Pixels) =>
  Array.from({ length: data.length / 3 }, (_, i) => rgbToLab([data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!]));

/** A golden thing on a red ground: flat, or with the traces of a brush. */
const flat = paint((x, y) => (x > 40 && x < 60 && y > 30 && y < 50 ? GOLD : PAGE));
const worked = paint((x, y) => (x > 40 && x < 60 && y > 30 && y < 50 ? GOLD : (x + y) % 3 ? '#b9371b' : '#dc4a2a'));

describe('a dab', () => {
  it('shows nothing when it is the page and the ground is flat', () => {
    expect(leftOf(lab(PAGE), lab(PAGE), pixelsOf(flat))).toBe(0);
    expect(showsSomething(lab(PAGE), lab(PAGE), pixelsOf(flat))).toBe(false);
  });

  it('shows the ground when that was worked with the brush', () => {
    expect(leftOf(lab(PAGE), lab(PAGE), pixelsOf(worked))).toBeGreaterThan(0.9);
    expect(showsSomething(lab(PAGE), lab(PAGE), pixelsOf(worked))).toBe(true);
  });

  it('shows its colour wherever it is, also in a tiny place, when it is not like the page', () => {
    expect(leftOf(lab(GOLD), lab(PAGE), pixelsOf(flat))).toBeCloseTo(0.0361, 4);
    expect(showsSomething(lab(GOLD), lab(PAGE), pixelsOf(flat))).toBe(true);
  });
});

describe('the dabs of a work', () => {
  const pigments = [{ name: 'red', hex: PAGE }, { name: 'yellow', hex: GOLD }];

  it('are those of work.json without the ones that would empty the painting', () => {
    expect(chooseColours(flat, ALL, { colours: COLOURS, pigments }).pigments).toEqual([pigments[1]]);
    expect(chooseColours(worked, ALL, { colours: COLOURS, pigments }).pigments).toEqual(pigments);
  });

  it('are never chosen from what would empty the painting', () => {
    const found = chooseColours(flat, ALL, { colours: COLOURS }).pigments.map(({ hex }) => hex);
    expect(found).toEqual([GOLD]);
    expect(chooseColours(worked, ALL, { colours: COLOURS }).pigments.length).toBeGreaterThan(1);
  });

  it('are named when one of them was left out', () => {
    expect(leftOut(pigments, [pigments[1]!])).toEqual([expect.stringMatching(/^"red" gets no dab/)]);
    expect(leftOut(pigments, pigments)).toEqual([]);
    expect(leftOut(undefined, pigments)).toEqual([]);
  });
});
