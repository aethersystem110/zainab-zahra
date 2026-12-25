import { lengthsOf } from '../../plugins/facts.ts';
import { deckAt, type Deck } from '../core/deck.ts';
import { groundAt, type Ground } from '../core/ground.ts';
import type { Frame, Piece } from '../core/layout.ts';
import type { Spring } from '../core/math.ts';
import { sequenceOf, type Sequence } from '../core/sequence.ts';
import type { Rgb } from '../core/colour.ts';
import type { Colours, Kind, Work } from '../core/types.ts';
import { FIT, type View } from '../core/zoom.ts';
import { EMPTY_TRAIL, type Trail } from '../render/trail.ts';

export type Filter = 'all' | Kind;
export type Mode = 'deck' | 'work' | 'about';

/** The page of one folio takes a colour from its palette, brushed over the old one. At f = 1 it wears it. */
export interface Wash {
  readonly slot: number;
  readonly from: Colours;
  readonly to: Colours;
  readonly f: number;
}

/** The opening: dabs land, then the page is brushed over them and the deck arrives. */
export interface Intro {
  readonly grow: number;
  readonly brush: number;
  readonly waited: number;
}

/** One colour of the painting stays while the others step back into the page. */
export interface Only {
  /** The dab the pointer went to last, and since when it has been there, in milliseconds. */
  readonly asked: string | null;
  readonly since: number;
  /** The colour that is kept, once the pointer has rested on its dab. */
  readonly kept: string | null;
  /** The same colour on its way from dab to dab, in OKLab. */
  readonly lab: Rgb | null;
  readonly amount: number;
}

/** A way or a speed on the screen, in CSS pixels or CSS pixels a second. */
export interface Way {
  readonly x: number;
  readonly y: number;
}

export const NO_WAY: Way = { x: 0, y: 0 };

export interface AppState {
  readonly works: readonly Work[];
  /** The same works, as far as the layout has to know them. */
  readonly pieces: readonly Piece[];
  readonly frame: Frame;
  /** True when the visitor asked their device for less motion. */
  readonly calm: boolean;
  readonly mode: Mode;
  readonly filter: Filter;
  /** A filter that waits until the deck has squared up. */
  readonly nextFilter: Filter | null;
  readonly deck: Deck;
  /** When a folio was last turned for a visitor who wants less motion, in milliseconds. */
  readonly calmTurn: number;
  readonly sequence: Sequence;
  readonly ground: Ground;
  readonly intro: Intro;
  /** 0 = the painting on its folio, 1 = the painting alone. */
  readonly open: Spring;
  /** How far a visitor has pushed an opened painting away; at 1 it goes back to its folio. */
  readonly away: number;
  /** A hand holds it there. Only when it lets go the painting springs back. */
  readonly gripped: boolean;
  /** How far one finger has pulled it from its place. */
  readonly pulled: Way;
  /** How fast an enlarged painting goes on after it was thrown. */
  readonly glide: Way;
  /** The hand turns the deck sideways, and how much of that the folios show: 0 = they fall, 1 = they go aside with it. */
  readonly sideways: boolean;
  readonly aside: number;
  /** 0 = the painting, 1 = the back of the folio. */
  readonly turned: Spring;
  /** The folio with the text about her on its back. */
  readonly turnedSlot: number;
  /** How high that text is, in pixels, as soon as it has been measured. */
  readonly aboutHeight: number;
  /** 0 = fanned out, 1 = one pile. */
  readonly squared: Spring;
  /** 0 = opened size, 1 = real size. */
  readonly life: Spring;
  readonly lifeSize: boolean;
  /** How far a visitor has moved a painting that is larger than the screen at its real size. */
  readonly lifeShift: Way;
  readonly pixelsPerMm: number;
  readonly view: View;
  readonly viewTarget: View;
  /** How far up each folio behind is, from 0 to 1, by slot. Those at rest are not in it. */
  readonly lifts: ReadonlyMap<number, number>;
  /** The folio under the pointer. */
  readonly liftSlot: number | null;
  readonly tilt: readonly [number, number];
  readonly tiltTarget: readonly [number, number];
  readonly lens: { readonly u: number; readonly v: number; readonly amount: number };
  readonly lensOn: boolean;
  /** How finely each visible folio is painted, by slot. */
  readonly detail: ReadonlyMap<number, number>;
  /** How much of her name is written. Its letters may arrive after the page. */
  readonly written: number;
  /** How much of the painting shows inside the letters, by slot. */
  readonly filled: ReadonlyMap<number, number>;
  /** How much of the full scan is mixed into the front painting. */
  readonly scan: number;
  readonly only: Only;
  /** The dab under the pointer. */
  readonly onlyHex: string | null;
  readonly wash: Wash | null;
  /** The page colour a visitor has picked from the painting in front. The page is painted as soon as it can be. */
  readonly tint: { readonly slot: number; readonly colours: Colours } | null;
  readonly trail: Trail;
}

export const REST: Spring = { x: 0, v: 0 };
export const FULL: Spring = { x: 1, v: 0 };
export const INTRO_DONE: Intro = { grow: 1, brush: 1, waited: 0 };
export const INTRO_START: Intro = { grow: 0, brush: 0, waited: 0 };

export interface Start {
  readonly works: readonly Work[];
  readonly frame: Frame;
  readonly calm: boolean;
  readonly mode: Mode;
  /** The work in front. */
  readonly work: number;
  readonly pixelsPerMm: number;
}

export const startState = ({ works, frame, calm, mode, work, pixelsPerMm }: Start): AppState => ({
  works,
  pieces: works.map((w) => ({ aspect: w.aspect, lengths: lengthsOf(w) })),
  frame,
  calm,
  mode,
  filter: 'all',
  nextFilter: null,
  deck: deckAt(work),
  calmTurn: -1e9,
  sequence: sequenceOf(works.map((_, i) => i)),
  ground: groundAt(work),
  intro: calm || mode !== 'deck' ? INTRO_DONE : INTRO_START,
  open: mode === 'work' ? FULL : REST,
  away: 0,
  gripped: false,
  pulled: NO_WAY,
  glide: NO_WAY,
  sideways: false,
  aside: 0,
  turned: mode === 'about' ? FULL : REST,
  turnedSlot: work,
  aboutHeight: Infinity,
  squared: REST,
  life: REST,
  lifeSize: false,
  lifeShift: NO_WAY,
  pixelsPerMm,
  view: FIT,
  viewTarget: FIT,
  lifts: new Map(),
  liftSlot: null,
  tilt: [0, 0],
  tiltTarget: [0, 0],
  lens: { u: 0.5, v: 0.5, amount: 0 },
  lensOn: false,
  detail: new Map(),
  written: 0,
  filled: new Map(),
  scan: 0,
  only: { asked: null, since: 0, kept: null, lab: null, amount: 0 },
  onlyHex: null,
  wash: null,
  tint: null,
  trail: EMPTY_TRAIL,
});

export const setOf = (works: readonly Work[], filter: Filter): readonly number[] =>
  works.flatMap((work, i) => (filter === 'all' || work.kind === filter ? [i] : []));

const FILTERS: readonly Filter[] = ['all', 'miniature', 'abstract'];

/** What a visitor can choose to see. With paintings of only one kind there is no choice. */
export const filtersFor = (works: readonly Work[]): readonly Filter[] =>
  FILTERS.every((filter) => setOf(works, filter).length > 0) ? FILTERS : [];
