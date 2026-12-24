import { depthOf, type Deck } from './deck.ts';
import type { Ground } from './ground.ts';
import { DEPTH, fadeAt, folioAt, framed, headroomOf, lineOf, openedPicture, pictureOn, type Frame } from './layout.ts';
import { clamp, easeOut, lerp, lerpRect, mod, smoothstep, type Rect } from './math.ts';
import { depthLimit, workAt, type Sequence } from './sequence.ts';
import type { Script } from './types.ts';
import { FIT, zoomedRect, type View } from './zoom.ts';

/** Everything the drawing code needs to know about one folio. */
export interface FolioDraw {
  readonly slot: number;
  readonly work: number;
  readonly depth: number;
  /** The sheet as far as it is drawn. In front its margin is the page itself, so there it ends at the ruled lines. */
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
  /** From here down the folio in front hides it. Null when none does. */
  readonly bottom: number | null;
}

export interface Pose {
  readonly frame: Frame;
  readonly deck: Deck;
  readonly ground: Ground;
  readonly sequence: Sequence;
  /** Height / width of each work's picture. */
  readonly aspects: readonly number[];
  /** 0 = deck, 1 = the front picture is opened. */
  readonly open: number;
  /** 0 = the painting, 1 = the back of the folio. */
  readonly turned: number;
  /** The folio that has been turned over, and where its back lies then. */
  readonly turnedSlot: number;
  readonly back: Rect;
  /** 0 = fanned out, 1 = squared up into one pile. */
  readonly squared: number;
  /** 0 = nothing is there yet, 1 = the deck has arrived. */
  readonly intro: number;
  readonly view: View;
  /** 0 = opened size, 1 = real size. */
  readonly life: number;
  /** Where a work lies at its real size. Null when nobody knows how large it is. */
  readonly lifeRectOf: (work: number) => Rect | null;
  /** How far the pointer has lifted each folio behind, from 0 to 1, by slot. */
  readonly lifts: ReadonlyMap<number, number>;
  readonly tilt: readonly [number, number];
}

export const scriptOf = (slot: number): Script => (mod(slot, 2) === 0 ? 'latin' : 'urdu');

const shifted = (r: Rect, dy: number): Rect => ({ ...r, y: r.y + dy });

type Lifting = Pick<Pose, 'frame' | 'lifts'>;

/** A folio that is up shows this much of what the one in front of it hides, in pixels. */
const liftOf = ({ frame, lifts }: Lifting, slot: number, depth: number): number => {
  const lift = lifts.get(slot) ?? 0;
  return lift && lift * Math.min(frame.step * 0.62, headroomOf(depth, frame));
};

/** A folio shows only above the one in front of it, also where the margin of that one is the page. */
const covered = (folios: readonly FolioDraw[]): readonly FolioDraw[] =>
  folios.map((folio, i) => {
    const nearer = folios[i + 1];
    const covers = nearer && folio.depth > 0.02 && nearer.alpha >= 1 && nearer.paperAlpha >= 1;
    if (!covers) return { ...folio, visible: 1, bottom: null };
    const slack = 0.05 + Math.abs(folio.bend) * 0.1;
    const visible = clamp((nearer.paper.y - folio.paper.y) / folio.paper.h + slack, 0, 1);
    return { ...folio, visible, bottom: nearer.paper.y };
  });

/** The folios where they lie when nobody points at them, so that one that is up does not cover the next strip. */
export const lowered = (folios: readonly FolioDraw[], lifting: Lifting): readonly FolioDraw[] =>
  lifting.lifts.size === 0 ? folios : covered(folios.map((folio) => {
    const up = liftOf(lifting, folio.slot, folio.depth);
    return up === 0 ? folio : { ...folio, paper: shifted(folio.paper, up), picture: shifted(folio.picture, up) };
  }));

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

/** How much of the page has the colour of this folio. */
const shareOfPage = ({ from, to, f }: Ground, slot: number): number =>
  (slot === from ? 1 - f : 0) + (slot === to ? f : 0);

/** How much of a folio's margin has become the page: all of it in front, as soon as the page has its colour. */
const bareAt = ({ ground, intro }: Pose, slot: number, depth: number): number =>
  Math.min(
    1 - smoothstep(0, 0.5, Math.abs(depth)),
    smoothstep(0.55, 1, shareOfPage(ground, slot)),
    smoothstep(0.6, 0.9, intro),
  );

/** Where the sheet lies. Once they are one pile, the folios behind lie under the painting in front. */
const sheetAt = (pose: Pose, slot: number, depth: number): Rect => {
  const { frame, open, turned, squared } = pose;
  const pile = Math.max(squared, smoothstep(0, PILED, open), smoothstep(0, 0.6, turned));
  const sunk = pile * clamp(depth, 0, 1) * frame.head * frame.folio.h;
  const fallen = depth < 0 ? Math.max(open, turned, squared) * frame.vh * 0.12 * -depth : 0;
  return shifted(folioAt(depth, frame, 1 - pile), sunk + fallen - liftOf(pose, slot, depth) + introShift(pose, depth));
};

/** While paintings are open the next one comes out of the page; it does not stand there all at once. */
const shownAt = ({ open, turned }: Pose, depth: number): number => {
  if (depth <= 0.5) return 1;
  if (turned >= 0.6) return 0;
  return open >= PILED ? 1 - smoothstep(0.62, 0.97, depth) : 1;
};

const folioPose = (pose: Pose, slot: number, limit: number): FolioDraw | null => {
  const { frame, deck, open } = pose;
  const depth = depthOf(deck, slot);
  const last = Math.min(DEPTH, limit + 0.7);
  if (depth > last || depth < -1.35) return null;
  const work = workAt(pose.sequence, slot);
  const sheet = sheetAt(pose, slot, depth);
  const mounted = pictureOn(sheet, pose.aspects[work]!, frame.head);
  const lines = framed(mounted, (lineOf(frame) * sheet.w) / frame.folio.w);
  const paper = lerpRect(sheet, lines, bareAt(pose, slot, depth));
  const opened = lerpRect(mounted, openedAt(pose, work, depth), open);
  const turned = slot === pose.turnedSlot ? pose.turned : 0;
  // the text about her needs another place than the painting on the other side
  const over = smoothstep(0, 1, turned);
  const [sheetNow, pictureNow] = turned > 0 ? [lerpRect(paper, pose.back, over), lerpRect(opened, pose.back, over)] : [paper, opened];
  const lean = lerp(1, 0.35, smoothstep(0.2, 0.9, Math.abs(depth)));
  const fade = Math.min(fadeAt(depth), clamp((last - depth) / 0.7, 0, 1));
  return {
    slot,
    work,
    depth,
    paper: sheetNow,
    paperAlpha: 1 - smoothstep(PILED, 0.95, open),
    picture: pictureNow,
    alpha: fade * shownAt(pose, depth) * alone(pose, slot, depth),
    bend: clamp(deck.pos.v * 0.15, -1, 1) * (depth < 0 ? 1.3 : 1) * (1 - 0.6 * open),
    tilt: [pose.tilt[0] * lean, pose.tilt[1] * lean],
    turned,
    visible: 1,
    bottom: null,
  };
};

/** The folios from back to front, in the order in which they are painted. */
export const composeFolios = (pose: Pose): readonly FolioDraw[] => {
  const k = Math.floor(pose.deck.pos.x);
  const limit = depthLimit(pose.sequence);
  const slots = Array.from({ length: 9 }, (_, i) => k + 7 - i);
  return covered(slots.map((slot) => folioPose(pose, slot, limit)).filter((f) => f !== null));
};

/** What lies under the pointer, the front folio first. */
export const folioUnder = (
  folios: readonly FolioDraw[], x: number, y: number,
): { readonly folio: FolioDraw; readonly onPicture: boolean } | null => {
  const within = (r: Rect): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  for (const folio of [...folios].reverse()) {
    if (folio.alpha < 0.5 || (folio.bottom !== null && y >= folio.bottom)) continue;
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
