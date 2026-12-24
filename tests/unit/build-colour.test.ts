import { describe, expect, it } from 'vitest';
import { chroma, contrast, hexToRgb, isHex, labToRgb, mix, rgbToLab } from '../../scripts/lib/colour.ts';

describe('hex colours', () => {
  it('reads #rrggbb', () => {
    expect(hexToRgb('#1b2a1c')).toEqual([27, 42, 28]);
    expect(hexToRgb('#FFFFFF')).toEqual([255, 255, 255]);
  });

  it.each(['1b2a1c', '#1b2', '#1b2a1cff', 'green', '#1b2a1g', ''])('refuses %j', (text) => {
    expect(isHex(text)).toBe(false);
    expect(() => hexToRgb(text)).toThrow('is not a colour');
  });
});

describe('contrast', () => {
  it('goes from 1 for the same colour to 21 for black on white', () => {
    expect(contrast('#93c08f', '#93c08f')).toBeCloseTo(1, 5);
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('agrees with the published value for #767676 on white and does not mind the order', () => {
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#ffffff', '#767676')).toBe(contrast('#767676', '#ffffff'));
  });
});

describe('OKLab', () => {
  it('gives the published values for white and red', () => {
    const white = rgbToLab([255, 255, 255]);
    expect(white[0]).toBeCloseTo(1, 4);
    expect(chroma(white)).toBeCloseTo(0, 4);
    const red = rgbToLab([255, 0, 0]);
    expect(red[0]).toBeCloseTo(0.628, 3);
    expect(red[1]).toBeCloseTo(0.2249, 3);
    expect(red[2]).toBeCloseTo(0.1258, 3);
  });

  it.each([[[27, 42, 28]], [[201, 106, 51]], [[0, 0, 0]], [[255, 255, 255]], [[12, 200, 250]]] as const)(
    'comes back to the same bytes for %j',
    (rgb) => {
      expect(labToRgb(rgbToLab(rgb))).toEqual(rgb);
    },
  );
});

describe('mix', () => {
  it('goes from the first colour to the second', () => {
    expect(mix([0, 100, 200], [100, 200, 0], 0)).toEqual([0, 100, 200]);
    expect(mix([0, 100, 200], [100, 200, 0], 0.5)).toEqual([50, 150, 100]);
    expect(mix([0, 100, 200], [100, 200, 0], 1)).toEqual([100, 200, 0]);
  });
});
