/** Colour maths for the checks and the pictures. Red, green and blue are bytes, 0 to 255. */

export type Rgb = readonly [number, number, number];
/** OKLab: lightness 0 to 1, green to red, blue to yellow. Equal distances look equally different. */
export type Lab = readonly [number, number, number];

const HEX = /^#[0-9a-f]{6}$/i;

export const isHex = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

export function hexToRgb(hex: string): Rgb {
  if (!isHex(hex)) throw new Error(`"${hex}" is not a colour such as #1b2a1c.`);
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** The light behind every byte value, so that loops over pixels need no powers. */
const LIGHT = Float64Array.from({ length: 256 }, (_, byte) => {
  const part = byte / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
});

const toLight = (byte: number): number => LIGHT[byte] ?? 0;

const toByte = (light: number): number => {
  const part = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, part)) * 255);
};

export function rgbToLab(rgb: Rgb): Lab {
  const r = toLight(rgb[0]);
  const g = toLight(rgb[1]);
  const b = toLight(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function labToRgb([lightness, a, b]: Lab): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toByte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toByte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toByte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** How colourful a colour is; 0 for greys. */
export const chroma = (lab: Lab): number => Math.hypot(lab[1], lab[2]);

/** The colour a share of the way from one colour to another. */
export const mix = (from: Rgb, to: Rgb, share: number): Rgb => [
  Math.round(from[0] + (to[0] - from[0]) * share),
  Math.round(from[1] + (to[1] - from[1]) * share),
  Math.round(from[2] + (to[2] - from[2]) * share),
];

const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * toLight(r) + 0.7152 * toLight(g) + 0.0722 * toLight(b);
};

/** WCAG contrast between two colours, from 1 (the same) to 21 (black on white). */
export function contrast(one: string, two: string): number {
  const [a, b] = [luminance(one), luminance(two)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
