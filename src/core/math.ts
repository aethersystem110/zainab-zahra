export const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Moves towards `to` by the same share every second, whatever the frame rate. */
export const damp = (from: number, to: number, rate: number, dt: number): number =>
  to + (from - to) * Math.exp(-rate * dt);

/** Moves towards `to`, never faster than `speed` units a second. */
export const approach = (from: number, to: number, speed: number, dt: number): number =>
  from + clamp(to - from, -speed * dt, speed * dt);

export interface Spring {
  readonly x: number;
  readonly v: number;
}

/** A spring that arrives as fast as it can without swinging past the target. */
export const spring = (s: Spring, target: number, stiffness: number, dt: number): Spring => {
  const offset = s.x - target;
  const drive = s.v + stiffness * offset;
  const fade = Math.exp(-stiffness * dt);
  return {
    x: target + (offset + drive * dt) * fade,
    v: (drive - stiffness * (offset + drive * dt)) * fade,
  };
};

export const settled = (s: Spring, target: number, slack = 0.0005): boolean =>
  Math.abs(s.x - target) < slack && Math.abs(s.v) < slack * 20;

/** Fast away, long soft landing. */
export const easeOut = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 4;
export const easeInOut = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2;
};

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
});

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
