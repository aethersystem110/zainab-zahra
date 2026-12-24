import { clamp, damp, type Rect } from './math.ts';

/** How the opened picture is enlarged and moved. x and y shift its centre, in CSS pixels. */
export interface View {
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

export interface Bounds {
  /** The picture at zoom 1. */
  readonly rect: Rect;
  readonly vw: number;
  readonly vh: number;
  readonly max: number;
}

export const FIT: View = { zoom: 1, x: 0, y: 0 };

/** At the closest, one pixel of the scan covers this many of the screen. Beyond that nothing is left to see. */
const CLOSEST = 2.4;

export const maxZoom = (scanWidth: number, openedWidth: number): number =>
  clamp((CLOSEST * scanWidth) / openedWidth, 3, 24);

export const zoomedRect = (rect: Rect, view: View): Rect => {
  const w = rect.w * view.zoom;
  const h = rect.h * view.zoom;
  return { x: rect.x + rect.w / 2 + view.x - w / 2, y: rect.y + rect.h / 2 + view.y - h / 2, w, h };
};

/**
 * This much of the window may stay empty beside a picture that is larger than it. So the corners of a painting
 * can be brought out from under the buttons, and one that grows does not slip away under the fingers.
 */
export const AIR = 0.15;

/** Keeps a small picture inside the window, and a large one covering it, but for the air. rest: its middle at zoom 1. */
const keep = (centre: number, size: number, windowSize: number, rest: number): number => {
  const [a, b] = [size / 2, windowSize - size / 2];
  // above the words on a phone it rests high up, and from there it may grow as well
  const air = Math.max(AIR * windowSize, Math.abs(rest - windowSize / 2));
  return clamp(centre, Math.min(a, b) - air, Math.max(a, b) + air);
};

const limited = (view: View, bounds: Bounds): View => {
  if (view.zoom <= 1.0001) return FIT;
  const { rect, vw, vh } = bounds;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return {
    zoom: view.zoom,
    x: keep(cx + view.x, rect.w * view.zoom, vw, cx) - cx,
    y: keep(cy + view.y, rect.h * view.zoom, vh, cy) - cy,
  };
};

/** Zooming in holds the spot under the pointer still; zooming out leads back to the whole picture. */
export const zoomAt = (view: View, factor: number, px: number, py: number, bounds: Bounds): View => {
  const zoom = clamp(view.zoom * factor, 1, bounds.max);
  if (zoom <= view.zoom) {
    const share = view.zoom <= 1 ? 0 : (zoom - 1) / (view.zoom - 1);
    return limited({ zoom, x: view.x * share, y: view.y * share }, bounds);
  }
  const k = zoom / view.zoom;
  const cx = bounds.rect.x + bounds.rect.w / 2;
  const cy = bounds.rect.y + bounds.rect.h / 2;
  return limited(
    { zoom, x: px + (cx + view.x - px) * k - cx, y: py + (cy + view.y - py) * k - cy },
    bounds,
  );
};

/**
 * The window has another size, for instance because a phone was turned. An enlarged picture stays as large
 * as it was, with the same spot in the middle.
 */
export const carriedOver = (view: View, was: Bounds, now: Bounds): View => {
  if (view.zoom <= 1) return FIT;
  const seen = zoomedRect(was.rect, view);
  const zoom = clamp(seen.w / now.rect.w, 1, now.max);
  const [u, v] = [(was.vw / 2 - seen.x) / seen.w, (was.vh / 2 - seen.y) / seen.h];
  const { rect, vw, vh } = now;
  const x = vw / 2 + (0.5 - u) * rect.w * zoom - (rect.x + rect.w / 2);
  const y = vh / 2 + (0.5 - v) * rect.h * zoom - (rect.y + rect.h / 2);
  return limited({ zoom, x, y }, now);
};

export const panBy = (view: View, dx: number, dy: number, bounds: Bounds): View =>
  limited({ ...view, x: view.x + dx, y: view.y + dy }, bounds);

export const followView = (view: View, target: View, dt: number): View => {
  const zoom = Math.exp(damp(Math.log(view.zoom), Math.log(target.zoom), 13, dt));
  const next = { zoom, x: damp(view.x, target.x, 13, dt), y: damp(view.y, target.y, 13, dt) };
  const there =
    Math.abs(Math.log(zoom / target.zoom)) < 0.0004 &&
    Math.abs(next.x - target.x) < 0.1 &&
    Math.abs(next.y - target.y) < 0.1;
  return there ? target : next;
};
