import { depthOf, type Deck } from './deck.ts';
import {
  backOfFolio, DEPTH, fadeAt, folioAt, openedPicture, pictureOn, type Frame,
} from './layout.ts';
import { clamp, easeOut, lerp, lerpRect, mod, smoothstep, type Rect } from './math.ts';
import { depthLimit, workAt, type Sequence } from './sequence.ts';
import type { Script } from './types.ts';
import { FIT, zoomedRect, type View } from './zoom.ts';

/** Everything the drawing code needs to know about one folio. */
export interface FolioDraw {
  readonly slot: number;
  readonly work: number;
  readonly depth: number;
  readonly paper: Rect;
  readonly paperAlpha: number;
  readonly picture: Rect;
  readonly alpha: number;
  readonly bend: number;
  readonly tilt: readonly [number, number];
  /** 0 = the painting faces us, 1 = the back does. */
  readonly turned: number;
  /** Share of the height that is not hidden by the folio in front. */
  readonly visible: number;
}

export interface Pose {
  readonly frame: Frame;
  readonly deck: Deck;
  readonly sequence: Sequence;
  /** Height / width of each work's picture. */
  readonly aspects: readonly number[];
  /** 0 = deck, 1 = the front picture is opened. */
  readonly open: number;
  /** 0 = the painting, 1 = the back of the folio. */
  readonly turned: number;
  /** 0 = fanned out, 1 = squared up into one pile. */
  readonly squared: number;
  /** 0 = nothing is there yet, 1 = the deck has arrived. */
  readonly intro: number;
  readonly view: View;
  /** 0 = opened size, 1 = real size. */
  readonly life: number;
  /** Where a work lies at its real size. Null when nobody knows how large it is. */
  readonly lifeRectOf: (work: number) => Rect | null;
  readonly lifted: { readonly slot: number; readonly amount: number } | null;
  readonly tilt: readonly [number, number];
}

export const scriptOf = (slot: number): Script => (mod(slot, 2) === 0 ? 'latin' : 'urdu');

const shifted = (r: Rect, dy: number): Rect => ({ ...r, y: r.y + dy });
const middleOf = (r: Rect): number => r.x + r.w / 2;

const scaled = (r: Rect, k: number, dy = 0): Rect => ({
  x: r.x + (r.w * (1 - k)) / 2,
  y: r.y + (r.h * (1 - k)) / 2 + dy,
  w: r.w * k,
  h: r.h * k,
});

/** An opened picture at some depth: the next one waits hidden behind, the last one leaves below. */
const openedAt = (pose: Pose, work: number, depth: number): Rect => {
  const { frame, view, life } = pose;
  const rest = zoomedRect(openedPicture(pose.aspects[work]!, frame), Math.abs(depth) < 0.5 ? view : FIT);
  const lifeRect = life > 0 ? pose.lifeRectOf(work) : null;
  const real = lifeRect ? lerpRect(rest, lifeRect, life) : rest;
  if (depth >= 0) return scaled(real, 1 - 0.16 * Math.min(depth, 1));
  // far enough down that nothing of it shows, however large it is
  const away = frame.vh * 1.06 - real.y + real.h * 0.1;
  return scaled(real, 1 - 0.2 * depth, -depth * away);
};

/** An opening folio leaves its paper only after the ones behind have squared up under it. */
const PILED = 0.5;

const introShift = (pose: Pose, depth: number): number => {
  if (pose.intro >= 1) return 0;
  const start = 0.34 + 0.05 * clamp(depth, 0, 6);
  return (1 - easeOut((pose.intro - start) / 0.6)) * pose.frame.vh * (depth < 0 ? 0.3 : 1.05);
};

/** Turned back quickly, a small deck would show the same work at both of its ends for a moment. */
const alone = ({ deck, sequence }: Pose, slot: number, depth: number): number => {
  const n = sequence.set.length;
  return depth > 0 && n > 2 ? clamp((-1.07 - depthOf(deck, slot - n)) / 0.28, 0, 1) : 1;
};

const folioPose = (pose: Pose, slot: number, limit: number): FolioDraw | null => {
  const { frame, deck, open, turned, squared } = pose;
  const depth = depthOf(deck, slot);
  const last = Math.min(DEPTH, limit + 0.7);
  if (depth > last || depth < -1.35) return null;
  const work = workAt(pose.sequence, slot);
  const aspect = pose.aspects[work]!;
  const front = Math.abs(depth) < 0.5;
  const lift = pose.lifted?.slot === slot ? pose.lifted.amount * frame.step * 0.62 : 0;
  const pile = Math.max(squared, smoothstep(0, PILED, open), smoothstep(0, 0.6, turned));
  const rest = folioAt(depth, frame, 1 - pile);
  const fallen = depth < 0 ? Math.max(open, turned) * frame.vh * 0.12 * -depth : 0;
  const paper = shifted(rest, fallen - lift + introShift(pose, depth));
  const mounted = pictureOn(paper, aspect);
  const opened = lerpRect(mounted, openedAt(pose, work, depth), open);
  const back = front && turned > 0 ? backOfFolio(frame) : null;
  const over = smoothstep(0, 1, turned);
  // the folio turns around its own middle, so all of it goes where the text needs it
  const aside = back ? (middleOf(back) - middleOf(paper)) * over : 0;
  const lean = lerp(1, 0.35, smoothstep(0.2, 0.9, Math.abs(depth)));
  const fade = Math.min(fadeAt(depth), clamp((last - depth) / 0.7, 0, 1));
  // once they are one pile, the folios behind are covered by the front one
  const hidden = depth > 0.5 && (open >= PILED || turned >= 0.6) ? 0 : 1;
  return {
    slot,
    work,
    depth,
    paper: { ...paper, x: paper.x + aside },
    paperAlpha: 1 - smoothstep(PILED, 0.95, open),
    picture: back ? lerpRect(opened, back, over) : opened,
    alpha: fade * hidden * alone(pose, slot, depth),
    bend: clamp(deck.pos.v * 0.15, -1, 1) * (depth < 0 ? 1.3 : 1) * (1 - 0.6 * open),
    tilt: [pose.tilt[0] * lean, pose.tilt[1] * lean],
    turned: front ? turned : 0,
    visible: 1,
  };
};

/** Folios behind the front one only need their top strip drawn. */
const withVisible = (folios: readonly FolioDraw[]): readonly FolioDraw[] =>
  folios.map((folio, i) => {
    const before = folios[i + 1];
    if (!before || folio.depth <= 0.02 || before.alpha < 1 || before.paperAlpha < 1) return folio;
    const slack = 0.05 + Math.abs(folio.bend) * 0.1;
    return { ...folio, visible: clamp((before.paper.y - folio.paper.y) / folio.paper.h + slack, 0, 1) };
  });

/** The folios from back to front, in the order in which they are painted. */
export const composeFolios = (pose: Pose): readonly FolioDraw[] => {
  const k = Math.floor(pose.deck.pos.x);
  const limit = depthLimit(pose.sequence);
  const slots = Array.from({ length: 9 }, (_, i) => k + 7 - i);
  return withVisible(slots.map((slot) => folioPose(pose, slot, limit)).filter((f) => f !== null));
};

/** What lies under the pointer, the front folio first. */
export const folioUnder = (
  folios: readonly FolioDraw[], x: number, y: number,
): { readonly folio: FolioDraw; readonly onPicture: boolean } | null => {
  const within = (r: Rect): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  for (const folio of [...folios].reverse()) {
    if (folio.alpha < 0.5) continue;
    if (within(folio.picture)) return { folio, onPicture: true };
    if (folio.paperAlpha > 0.5 && within(folio.paper)) return { folio, onPicture: false };
  }
  return null;
};

/**
 * How finely a folio is painted: 0 = a few broad dabs, 5 = the painting itself.
 * Folios far back and folios in motion are broad; the one we look at is exact.
 */
export const detailFor = (depth: number, speed: number, ready: boolean, open: number): number => {
  const blur = clamp(Math.abs(speed) * 0.5, 0, 3) * (1 - 0.5 * open);
  const level = depth < 0 ? 5 - blur + depth * 2 : 5 - depth * 1.5 - blur;
  return clamp(level, 1.1, ready ? 5 : 1.4);
};
