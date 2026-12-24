export type Rgb = readonly [number, number, number];

/** "#rrggbb" to three numbers from 0 to 1, still gamma-coded as on screen. */
export const parseHex = (hex: string): Rgb => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`"${hex}" is not a colour like #8f8db4.`);
  const at = (i: number): number => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [at(1), at(3), at(5)];
};

export const toHex = (c: Rgb): string =>
  `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const luminance = (c: Rgb): number =>
  0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);

/** Contrast ratio as WCAG defines it: 1 to 21. */
export const contrast = (a: Rgb, b: Rgb): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** OKLab, where equal distances look about equally different. */
export const toLab = (c: Rgb): Rgb => {
  const [r, g, b] = [toLinear(c[0]), toLinear(c[1]), toLinear(c[2])];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** How different two colours look: 0 = the same, 0.1 = clearly another colour. */
export const difference = (a: Rgb, b: Rgb): number => {
  const [x, y] = [toLab(a), toLab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/**
 * While one colour of a painting is kept, colours up to the first distance from it stay, and those from the second
 * on have become the page. Hue counts for more than light and shadow. The build and the shader both use this.
 */
export const KEPT = { from: 0.075, to: 0.13, weights: [0.7, 1.3, 1.3] } as const;

type Inks = readonly [dark: Rgb, light: Rgb];
const SOFT: Inks = [[0.09, 0.08, 0.1], [0.98, 0.95, 0.9]];
const HARD: Inks = [[0, 0, 0], [1, 1, 1]];
/** WCAG asks for 4.5 to 1. One of the hard inks always reaches it. */
const READABLE = 4.55;

const better = ([dark, light]: Inks, ground: Rgb): Rgb =>
  contrast(dark, ground) >= contrast(light, ground) ? dark : light;

/** The ink that reads best on this ground: a soft one, or pure black or white on middle tones. */
export const inkFor = (ground: Rgb): Rgb => {
  const soft = better(SOFT, ground);
  return contrast(soft, ground) >= READABLE ? soft : better(HARD, ground);
};
