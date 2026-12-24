import { folioUnder, lowered, type FolioDraw } from '../core/compose.ts';
import { restOf } from '../core/deck.ts';
import { lift as liftPen, strokeTo } from '../render/trail.ts';
import type { AppState } from './state.ts';

/** What the pointer is over, in words the interface can use. */
export type Spot =
  | { readonly on: 'page' }
  | { readonly on: 'front'; readonly u: number; readonly v: number }
  | { readonly on: 'margin' }
  /** A folio behind the front one, or the one that has gone down to the lower edge. */
  | { readonly on: 'other'; readonly slot: number };

const TILT = { x: 0.15, y: 0.11 } as const;

export const spotAt = (state: AppState, folios: readonly FolioDraw[], x: number, y: number): Spot => {
  const hit = folioUnder(lowered(folios, state), x, y);
  if (!hit) return { on: 'page' };
  const { folio, onPicture } = hit;
  if (folio.slot !== restOf(state.deck)) return { on: 'other', slot: folio.slot };
  if (!onPicture) return { on: 'margin' };
  const r = folio.picture;
  return { on: 'front', u: (x - r.x) / r.w, v: (y - r.y) / r.h };
};

const canPoint = (state: AppState): boolean => state.mode === 'deck' && state.open.x <= 0.02 && state.intro.brush >= 1;

/** Somebody looks closer: the folio leans towards the pointer or finger, and her name magnifies the spot under it. */
export const lookAt = (state: AppState, spot: Spot, x: number, y: number): AppState => {
  if (!canPoint(state)) return { ...state, tiltTarget: [0, 0], lensOn: false, liftSlot: null };
  const { vw, vh } = state.frame;
  const front = spot.on === 'front';
  return {
    ...state,
    tiltTarget: state.calm ? [0, 0] : [(x / vw - 0.5) * TILT.x, (y / vh - 0.5) * TILT.y],
    lensOn: front,
    lens: front ? { ...state.lens, u: spot.u, v: spot.v } : state.lens,
  };
};

/** A mouse moves over the deck: besides, folios behind come up and the page takes strokes. */
export const pointAt = (
  state: AppState, spot: Spot, x: number, y: number, seconds: number, random: () => number,
): AppState => {
  const looking = lookAt(state, spot, x, y);
  if (!canPoint(state)) return looking;
  const draws = spot.on === 'page' && !state.calm;
  return {
    ...looking,
    liftSlot: spot.on === 'other' ? spot.slot : null,
    trail: draws ? strokeTo(state.trail, x, y, seconds, random) : liftPen(state.trail),
  };
};

export const pointAway = (state: AppState): AppState => ({
  ...state,
  tiltTarget: [0, 0],
  lensOn: false,
  liftSlot: null,
  trail: liftPen(state.trail),
});
