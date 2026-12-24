import { clamp } from '../core/math.ts';
import { TRAIL } from './shaders/strokes.ts';

/** One stroke left on the page by the pointer. */
export interface Stroke {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly length: number;
  readonly width: number;
  readonly born: number;
  readonly tone: number;
}

/** Seconds until a stroke has dried away. */
export const STROKE_LIFE = 1.4;
const GAP = 34;

export interface Trail {
  readonly strokes: readonly Stroke[];
  readonly last: { readonly x: number; readonly y: number } | null;
}

export const EMPTY_TRAIL: Trail = { strokes: [], last: null };

/** The pointer has moved: every few centimetres it leaves a stroke along its way. */
export const strokeTo = (trail: Trail, x: number, y: number, now: number, random: () => number): Trail => {
  if (!trail.last) return { ...trail, last: { x, y } };
  const dx = x - trail.last.x;
  const dy = y - trail.last.y;
  const distance = Math.hypot(dx, dy);
  if (distance < GAP) return trail;
  const stroke: Stroke = {
    x: trail.last.x - dx * 0.25,
    y: trail.last.y - dy * 0.25,
    angle: Math.atan2(dy, dx) + (random() - 0.5) * 0.25,
    length: clamp(distance * 2.1, 70, 330),
    width: clamp(20 + distance * 0.32, 24, 92) * (0.8 + random() * 0.5),
    born: now,
    tone: random() * 0.999,
  };
  return { strokes: [...trail.strokes, stroke].slice(-TRAIL), last: { x, y } };
};

export const lift = (trail: Trail): Trail => (trail.last ? { ...trail, last: null } : trail);

export const dryOut = (trail: Trail, now: number): Trail => {
  const wet = trail.strokes.filter((s) => now - s.born < STROKE_LIFE);
  return wet.length === trail.strokes.length ? trail : { ...trail, strokes: wet };
};

export const trailData = (trail: Trail): Float32Array => {
  const data = new Float32Array(TRAIL * 8);
  trail.strokes.forEach((s, i) => data.set([s.x, s.y, s.angle, s.length, s.width, s.born, 0, s.tone], i * 8));
  return data;
};
