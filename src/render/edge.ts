import type { FolioDraw } from '../core/compose.ts';

export interface Quad {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}

/** A line across the window: its height at x = 0, and how much lower it lies with every pixel to the right. */
export type Line = readonly [number, number];

/** Far below every window, so that nothing is cut off. */
export const NOWHERE: Line = [1e6, 0];

/** Where a point of a folio lies in the window: the same sum as in CARD_VS, for a sheet that is not being turned over. */
const seen = ({ bend, tilt }: FolioDraw, quad: Quad, eye: number, x: number, y: number): readonly [number, number] => {
  const [w, h] = [quad.r - quad.l, quad.b - quad.t];
  const [cx, cy] = [quad.l + w / 2, quad.t + h / 2];
  const by = ((y - quad.t) / h) * 2 - 1;
  const z = bend * h * 0.16 * (1 - by * by);
  const qx = x - cx;
  const qy = y - cy + bend * h * 0.03 * by * by;
  const [c, s] = [Math.cos(tilt[0]), Math.sin(tilt[0])];
  const depth = z * c + qx * s - qy * Math.sin(tilt[1]);
  const k = eye / (eye - depth);
  return [cx + (qx * c - z * s) * k, cy + qy * Math.cos(tilt[1]) * k];
};

/** The upper edge of a sheet as one sees it. It stays straight however the sheet bends and leans. */
export const upperEdge = (folio: FolioDraw, quad: Quad, eye: number): Line => {
  const { x, y, w } = folio.paper;
  const [ax, ay] = seen(folio, quad, eye, x, y);
  const [bx, by] = seen(folio, quad, eye, x + w, y);
  const slope = (by - ay) / (bx - ax);
  return [ay - ax * slope, slope];
};
