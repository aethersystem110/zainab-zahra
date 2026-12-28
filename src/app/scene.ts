import { parseHex, type Rgb } from '../core/colour.ts';
import { composeFolios, scriptOf, type FolioDraw, type Pose } from '../core/compose.ts';
import { depthOf } from '../core/deck.ts';
import { coveredAt, FLOOD, groundIsStill, pageOf } from '../core/ground.ts';
import {
  aboutAt, DEPTH, folioAt, lineOf, mountedAt, openedPicture, paintingAt, type AboutPlace,
} from '../core/layout.ts';
import { clamp, lerp, lerpRect, smoothstep, type Rect } from '../core/math.ts';
import { lifeSizeRect } from '../core/measure.ts';
import { workAt } from '../core/sequence.ts';
import type { Colours } from '../core/types.ts';
import type { FolioPaint, Ink, PageDraw, SceneDraw } from '../render/scene.ts';
import { coloursAt } from './page.ts';
import type { AppState, Wash } from './state.ts';

const inkCache = new Map<string, Ink>();

/** Colours as numbers. The same few come up in every frame, so they are kept. */
const inkOf = (c: Colours): Ink => {
  const key = c.page + c.paint + c.name + c.ink;
  const known = inkCache.get(key);
  if (known) return known;
  const ink: Ink = { page: parseHex(c.page), paint: parseHex(c.paint), name: parseHex(c.name), ink: parseHex(c.ink) };
  inkCache.set(key, ink);
  return ink;
};

export const aboutOf = ({ frame, aboutHeight }: AppState): AboutPlace => aboutAt(frame, aboutHeight);

/** What her name stands around: the painting, or the text about her once the folio is turned over. */
const frontOf = (state: AppState, work: number): Rect => {
  const painting = paintingAt(state.frame, state.works[work]!.aspect);
  return state.turned.x > 0 ? lerpRect(painting, aboutOf(state).front, smoothstep(0, 1, state.turned.x)) : painting;
};

/** Beside an opened painting her name stands in the corner, and beside the text about her where that needs its place. */
export const cornerOf = (state: AppState): number =>
  Math.max(state.open.x, state.turned.x > 0 && aboutOf(state).crowded ? state.turned.x : 0);

const pageAt = (state: AppState, slot: number, colours?: Colours): PageDraw => {
  const work = workAt(state.sequence, slot);
  return {
    work,
    script: scriptOf(slot),
    front: frontOf(state, work),
    corner: cornerOf(state),
    filled: state.filled.get(slot) ?? 0,
    ...inkOf(colours ?? coloursAt(state, slot)),
  };
};

type Pages = Pick<SceneDraw, 'from' | 'to' | 'f'>;

/** Which page lies on the ground, and which one is being painted over it. */
const pagesOf = (state: AppState): Pages => {
  const { ground, wash, deck } = state;
  if (state.intro.brush < 1) {
    const page = pageAt(state, ground.from);
    return { from: page, to: page, f: clamp(state.intro.brush / 0.8, 0, 1) };
  }
  if (wash && wash.f < 1) {
    const f = Math.min(1, wash.f / FLOOD.done);
    return { from: pageAt(state, wash.slot, wash.from), to: pageAt(state, wash.slot, wash.to), f };
  }
  if (!groundIsStill(ground, deck.pos.x)) {
    const f = Math.min(1, ground.f / FLOOD.done);
    const to = pageAt(state, ground.to);
    return f >= 1 ? { from: to, to: null, f: 0 } : { from: pageAt(state, ground.from), to, f };
  }
  const slot = Math.round(deck.pos.x);
  return { from: pageAt(state, slot), to: state.trail.strokes.length > 0 ? pageAt(state, slot + 1) : null, f: 0 };
};

/** A work at its real size, moved to where a visitor has pushed it. */
export const lifeRectOf = (state: AppState, work: number): Rect | null => {
  const { size } = state.works[work]!;
  if (!size) return null;
  const rect = lifeSizeRect(size, state.pixelsPerMm, state.frame);
  return { ...rect, x: rect.x + state.lifeShift.x, y: rect.y + state.lifeShift.y };
};

export const poseOf = (state: AppState): Pose => ({
  frame: state.frame,
  deck: state.deck,
  ground: state.ground,
  sequence: state.sequence,
  pieces: state.pieces,
  open: state.open.x,
  turned: state.turned.x,
  turnedSlot: state.turnedSlot,
  back: aboutOf(state).back,
  squared: state.squared.x,
  intro: state.intro.brush,
  view: state.view,
  life: state.life.x,
  lifeRectOf: (work) => lifeRectOf(state, work),
  lifts: state.lifts,
  tilt: state.tilt,
  aside: state.aside,
  pulled: state.pulled,
});

const mixed = (a: Rgb, b: Rgb, share: number): Rgb => [lerp(a[0], b[0], share), lerp(a[1], b[1], share), lerp(a[2], b[2], share)];

/** The front folio takes the new colour of its page while the strokes are still close around it. */
const washed = ({ from, to, f }: Wash): Ink => {
  const [a, b, share] = [inkOf(from), inkOf(to), Math.min(1, f * 3)];
  const between = (part: keyof Ink): Rgb => mixed(a[part], b[part], share);
  return { page: between('page'), paint: between('paint'), name: between('name'), ink: between('ink') };
};

const paintOf = (state: AppState, pose: FolioDraw): FolioPaint => {
  const { frame, only, wash } = state;
  const { aspect } = state.works[pose.work]!;
  const front = Math.abs(pose.depth) < 0.5;
  const mounted = mountedAt(frame, aspect);
  const unit = lineOf(frame);
  const enlarged = (pose.picture.w / (mounted.w * pose.wide)) * unit;
  const turning = Math.sin(Math.PI * clamp(pose.turned, 0, 1));
  return {
    pose,
    ...(wash?.slot === pose.slot ? washed(wash) : inkOf(coloursAt(state, pose.slot))),
    aspect,
    detail: state.detail.get(pose.slot) ?? 1.1,
    line: pose.turned > 0 ? enlarged + (unit * 1.15 - enlarged) * smoothstep(0, 1, pose.turned) : enlarged,
    loose: Math.max(clamp(Math.abs(pose.depth) * 5 - 0.05, 0, 1), turning),
    scan: front ? state.scan : 0,
    only: front && only.lab && only.amount > 0 ? { lab: only.lab, amount: only.amount } : null,
  };
};

/** Strokes fly outwards from the painting that is arriving, also while it is still out of sight. */
const sourceOf = (state: AppState, folios: readonly FolioDraw[]): Rect => {
  const { frame, deck, ground, wash } = state;
  if (state.intro.brush < 1) return frame.folio;
  const arriving = groundIsStill(ground, deck.pos.x) ? Math.round(deck.pos.x) : ground.to;
  const slot = wash && wash.f < 1 ? wash.slot : arriving;
  const folio = folios.find((f) => f.slot === slot);
  const paper = folio?.paper ?? folioAt(clamp(depthOf(deck, slot), -1.35, DEPTH), frame);
  const opened = openedPicture(state.pieces[workAt(state.sequence, slot)]!, frame);
  return lerpRect(paper, opened, state.open.x);
};

/** From this many folios a second on they take the colour of the page, and wholly at the second number. */
const RACING = [3.3, 6.5] as const;

/** Paintings that race past would flash. They take most of the colour the page has at that moment. */
const airOf = ({ deck }: AppState, { from, to, f }: Pages): SceneDraw['air'] => {
  const amount = 0.9 * smoothstep(...RACING, Math.abs(deck.pos.v));
  return { amount, colour: mixed(from.page, (to ?? from).page, smoothstep(0, 0.35, to ? f : 0)) };
};

export const sceneOf = (state: AppState, folios: readonly FolioDraw[], now: number): SceneDraw => {
  const pages = pagesOf(state);
  return {
    frame: state.frame,
    now,
    ...pages,
    written: smoothstep(0, 1, state.written),
    source: sourceOf(state, folios),
    trail: state.trail,
    field: state.intro.brush < 1 ? { work: workAt(state.sequence, state.ground.from), grow: state.intro.grow } : null,
    lens: state.lens,
    air: airOf(state, pages),
    folios: folios.map((pose) => paintOf(state, pose)),
  };
};

export const foliosOf = (state: AppState): readonly FolioDraw[] => composeFolios(poseOf(state));

export interface PageUnder {
  readonly slot: number;
  readonly colours: Colours;
}

/** The page that lies under a place at this moment. A new one lies there once its strokes have gone over the place. */
export const pageUnder = (state: AppState, folios: readonly FolioDraw[], { x, y }: Pick<Rect, 'x' | 'y'>): PageUnder => {
  const { frame, ground, wash, deck } = state;
  const source = sourceOf(state, folios);
  const beyond = Math.hypot(
    Math.max(source.x - x, x - source.x - source.w, 0),
    Math.max(source.y - y, y - source.y - source.h, 0),
  );
  const when = FLOOD.done * coveredAt(beyond, Math.hypot(frame.vw, frame.vh));
  if (wash && wash.f < 1) return { slot: wash.slot, colours: wash.f < when ? wash.from : wash.to };
  const slot = groundIsStill(ground, deck.pos.x) ? Math.round(deck.pos.x) : pageOf(ground, when);
  return { slot, colours: coloursAt(state, slot) };
};
