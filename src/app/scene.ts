import { parseHex, toLab } from '../core/colour.ts';
import { composeFolios, scriptOf, type FolioDraw, type Pose } from '../core/compose.ts';
import { groundIsStill } from '../core/ground.ts';
import { aboutCoversName, openedPicture, pictureOn } from '../core/layout.ts';
import { clamp, lerpRect, smoothstep, type Rect } from '../core/math.ts';
import { lifeSizeRect } from '../core/measure.ts';
import { workAt } from '../core/sequence.ts';
import type { Colours } from '../core/types.ts';
import type { FolioPaint, Ink, PageDraw, SceneDraw } from '../render/scene.ts';
import type { AppState } from './state.ts';

/** The last strokes land before the movement they belong to ends, so no slivers linger. */
const FLOOD_DONE = 0.86;

const inkCache = new Map<string, Ink>();

/** Colours as numbers. The same few come up in every frame, so they are kept. */
const inkOf = (c: Colours): Ink => {
  const key = c.page + c.name + c.ink;
  const known = inkCache.get(key);
  if (known) return known;
  const ink: Ink = { page: parseHex(c.page), name: parseHex(c.name), ink: parseHex(c.ink) };
  inkCache.set(key, ink);
  return ink;
};

export const coloursAt = (state: AppState, slot: number): Colours =>
  state.tint?.slot === slot ? state.tint.colours : state.works[workAt(state.sequence, slot)]!.colours;

const pageAt = (state: AppState, slot: number, words: number, colours?: Colours): PageDraw => ({
  work: workAt(state.sequence, slot),
  script: scriptOf(slot),
  words,
  ...inkOf(colours ?? coloursAt(state, slot)),
});

type Pages = Pick<SceneDraw, 'from' | 'to' | 'f'>;

/** Which page lies on the ground, and which one is being painted over it. */
const pagesOf = (state: AppState): Pages => {
  const { ground, wash, deck, frame, turned } = state;
  const gone = Math.min(1, Math.max(state.open.x, aboutCoversName(frame) ? turned.x : 0) / FLOOD_DONE);
  if (state.intro.brush < 1) {
    const page = pageAt(state, ground.from, 1);
    return { from: page, to: page, f: clamp(state.intro.brush / 0.8, 0, 1) };
  }
  if (!groundIsStill(ground, deck.pos.x)) {
    const f = Math.min(1, ground.f / FLOOD_DONE);
    const to = pageAt(state, ground.to, 1 - gone);
    return f >= 1 ? { from: to, to: null, f: 0 } : { from: pageAt(state, ground.from, 1 - gone), to, f };
  }
  const slot = Math.round(deck.pos.x);
  if (wash) return { from: pageAt(state, slot, 0, wash.from), to: pageAt(state, slot, 0, wash.to), f: wash.f };
  if (gone >= 1) return { from: pageAt(state, slot, 0), to: null, f: 0 };
  if (gone > 0) {
    const own = state.works[workAt(state.sequence, slot)]!.colours;
    return { from: pageAt(state, slot, 1, own), to: pageAt(state, slot, 0), f: gone };
  }
  const next = state.trail.strokes.length > 0 ? pageAt(state, slot + 1, 1) : null;
  return { from: pageAt(state, slot, 1), to: next, f: 0 };
};

/** A work at its real size, moved to where a visitor has pushed it. */
export const lifeRectOf = (state: AppState, work: number): Rect | null => {
  const { size } = state.works[work]!;
  if (!size) return null;
  const rect = lifeSizeRect(size, state.pixelsPerMm, state.frame.vw, state.frame.vh);
  return { ...rect, x: rect.x + state.lifeShift.x, y: rect.y + state.lifeShift.y };
};

export const poseOf = (state: AppState): Pose => ({
  frame: state.frame,
  deck: state.deck,
  sequence: state.sequence,
  aspects: state.works.map((w) => w.aspect),
  open: state.open.x,
  turned: state.turned.x,
  squared: state.squared.x,
  intro: state.intro.brush,
  view: state.view,
  life: state.life.x,
  lifeRectOf: (work) => lifeRectOf(state, work),
  lifted: state.lift,
  tilt: state.tilt,
});

const paintOf = (state: AppState, pose: FolioDraw): FolioPaint => {
  const { frame, only } = state;
  const { aspect } = state.works[pose.work]!;
  const front = Math.abs(pose.depth) < 0.5;
  const mounted = pictureOn(frame.folio, aspect);
  const unit = frame.folio.w / 360;
  const enlarged = (pose.picture.w / mounted.w) * unit;
  const turning = Math.sin(Math.PI * clamp(pose.turned, 0, 1));
  const colours = front && state.wash ? state.wash.to : coloursAt(state, pose.slot);
  return {
    pose,
    ...inkOf(colours),
    aspect,
    detail: state.detail.get(pose.slot) ?? 1.1,
    line: pose.turned > 0 ? enlarged + (unit * 1.15 - enlarged) * smoothstep(0, 1, pose.turned) : enlarged,
    loose: Math.max(clamp(Math.abs(pose.depth) * 5 - 0.05, 0, 1), turning),
    scan: front ? state.scan : 0,
    only: front && only.hex && only.amount > 0 ? { lab: toLab(parseHex(only.hex)), amount: only.amount } : null,
  };
};

/** Strokes fly outwards from the painting that is arriving. */
const sourceOf = (state: AppState, folios: readonly FolioDraw[]): Rect => {
  if (state.intro.brush < 1) return state.frame.folio;
  const slot = groundIsStill(state.ground, state.deck.pos.x) ? Math.round(state.deck.pos.x) : state.ground.to;
  const folio = folios.find((f) => f.slot === slot);
  const rest = state.frame.folio;
  if (!folio) return rest;
  const opened = openedPicture(state.works[folio.work]!.aspect, state.frame);
  return lerpRect(folio.paper, opened, state.open.x);
};

export const sceneOf = (state: AppState, folios: readonly FolioDraw[], now: number): SceneDraw => ({
  frame: state.frame,
  now,
  ...pagesOf(state),
  source: sourceOf(state, folios),
  trail: state.trail,
  field: state.intro.brush < 1 ? { work: workAt(state.sequence, state.ground.from), grow: state.intro.grow } : null,
  lens: state.lens,
  folios: folios.map((pose) => paintOf(state, pose)),
});

export const foliosOf = (state: AppState): readonly FolioDraw[] => composeFolios(poseOf(state));
